//! Install settings (SCR-13): language, time zone, e-mail server and data retention.

use chrono::{DateTime, Duration, Utc};
use garde::Validate;
use sea_orm::{ColumnTrait, DbBackend, EntityTrait, PaginatorTrait, QueryFilter};
use serde::{Deserialize, Serialize};
use vespera::Schema;
use vespera::Validated;
use vespera::axum::Json;
use vespera::axum::extract::State;
use vespera::axum::http::StatusCode;

use crate::error::{ApiError, ApiResult};
use crate::models::monitor::{self, MonitorKind};
use crate::models::status_page;
use crate::notify::send_mail;
use crate::routes::api::channels::SendResult;
use crate::routes::api::health::Health;
use crate::services::cleanup::{self, CleanupReason};
use crate::services::page_domain;
use crate::services::settings::{
    self, BadExternalUrl, EXTERNAL_URL_KEY, EXTERNAL_URL_NOTICE_KEY, GENERAL_KEY, General,
    Language, RETENTION_KEY, Retention, SmtpSecurity, SmtpSettings, external_origin,
    valid_timezone,
};
use crate::utils::AppState;

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct SmtpView {
    pub host: String,
    pub port: u16,
    pub security: SmtpSecurity,
    pub username: Option<String>,
    pub has_password: bool,
    /// A password is stored but cannot be read any more (secret.key): to be typed again.
    pub password_lost: bool,
    pub from: String,
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct SettingsView {
    pub language: Language,
    /// IANA time zone used to show times.
    pub timezone: String,
    pub smtp: Option<SmtpView>,
    /// 외부 접속 주소: an origin such as "https://monitor.devfive.kr"; null while it is empty.
    pub external_url: Option<String>,
    /// The address is empty and nobody closed the notice about it (SCR-03-D2).
    pub external_url_notice: bool,
    /// Batch jobs, whose 신호 주소 is made from it (이 주소를 쓰는 곳).
    pub heartbeat_count: u64,
}

async fn view(state: &AppState) -> Result<SettingsView, ApiError> {
    let smtp = settings::smtp(&state.db).await?;
    let general: General = settings::get(&state.db, GENERAL_KEY)
        .await?
        .unwrap_or_default();
    let external_url = settings::external_url(&state.db).await?;
    let closed: Option<bool> = settings::get(&state.db, EXTERNAL_URL_NOTICE_KEY).await?;
    Ok(SettingsView {
        language: general.language,
        timezone: general.timezone,
        smtp: smtp.map(|s| SmtpView {
            password_lost: s.password_lost,
            has_password: s.password.as_deref().is_some_and(|p| !p.is_empty()),
            host: s.host,
            port: s.port,
            security: s.security,
            username: s.username,
            from: s.from,
        }),
        external_url_notice: external_url.is_none() && closed.is_none(),
        external_url,
        heartbeat_count: monitor::Entity::find()
            .filter(monitor::Column::Kind.eq(MonitorKind::Heartbeat))
            .count(&state.db)
            .await?,
    })
}

#[vespera::route(get, tags = ["settings"])]
pub async fn get_all(State(state): State<AppState>) -> ApiResult<SettingsView> {
    Ok(Json(view(&state).await?))
}

#[derive(Debug, Deserialize, Schema, Validate)]
#[serde(rename_all = "camelCase")]
pub struct GeneralInput {
    #[garde(skip)]
    pub language: Language,
    /// IANA time zone, e.g. "Asia/Seoul".
    #[garde(length(chars, min = 1, max = 64))]
    pub timezone: String,
}

#[vespera::route(put, path = "/general", tags = ["settings"], error_status = [422])]
pub async fn put_general(
    State(state): State<AppState>,
    Validated(Json(input)): Validated<Json<GeneralInput>>,
) -> ApiResult<SettingsView> {
    let timezone = input.timezone.trim().to_string();
    if !valid_timezone(&timezone) {
        return Err(ApiError::invalid("시간대 형식이 틀렸습니다"));
    }
    settings::put(
        &state.db,
        GENERAL_KEY,
        &General {
            language: input.language,
            timezone,
        },
    )
    .await?;
    Ok(Json(view(&state).await?))
}

#[derive(Debug, Deserialize, Schema, Validate)]
#[serde(rename_all = "camelCase")]
pub struct ExternalUrlInput {
    /// https://host(:port). Empty or null takes the address away.
    #[garde(length(chars, max = 255))]
    pub url: Option<String>,
}

fn origin_of(text: &str) -> Result<String, ApiError> {
    external_origin(text).map_err(|e| match e {
        BadExternalUrl::Shape => {
            ApiError::invalid("https:// 또는 http://로 시작하는 주소를 넣어 주세요")
        }
        BadExternalUrl::Path => ApiError::new(
            StatusCode::UNPROCESSABLE_ENTITY,
            "external_url_path",
            "https://도메인(:포트)까지만 넣어 주세요. 뒤에 경로는 쓸 수 없습니다",
        ),
    })
}

/// A 자체 도메인 opens its status page and nothing else, so the admin screens cannot be there too
/// (유진 12/22).
async fn keep_admin_open(state: &AppState, origin: &str) -> Result<(), ApiError> {
    let Some(domain) = page_domain::external_domain(origin) else {
        return Ok(());
    };
    let Some(row) = page_domain::owner(&state.db, &domain).await? else {
        return Ok(());
    };
    let title = status_page::Entity::find_by_id(row.status_page_id)
        .one(&state.db)
        .await?
        .map_or_else(String::new, |p| p.title);
    Err(ApiError::new(
        StatusCode::UNPROCESSABLE_ENTITY,
        "external_url_is_page",
        format!(
            "상태 페이지 ‘{title}’{} 쓰는 도메인입니다. 다른 주소를 넣어 주세요.",
            subject_particle(&title)
        ),
    ))
}

/// 이 after a last letter with a 받침, else 가.
fn subject_particle(word: &str) -> &'static str {
    let last = word.trim_end().chars().last().map_or(0, u32::from);
    let closed = (0xAC00..=0xD7A3).contains(&last) && !(last - 0xAC00).is_multiple_of(28);
    if closed { "이" } else { "가" }
}

#[vespera::route(put, path = "/external-url", tags = ["settings"], error_status = [422])]
pub async fn put_external_url(
    State(state): State<AppState>,
    Validated(Json(input)): Validated<Json<ExternalUrlInput>>,
) -> ApiResult<SettingsView> {
    match input.url.as_deref().map(str::trim) {
        None | Some("") => settings::remove(&state.db, EXTERNAL_URL_KEY).await?,
        Some(text) => {
            let origin = origin_of(text)?;
            keep_admin_open(&state, &origin).await?;
            settings::put(&state.db, EXTERNAL_URL_KEY, &origin).await?;
            // Emptied again later, the notice is new again.
            settings::remove(&state.db, EXTERNAL_URL_NOTICE_KEY).await?;
        }
    }
    Ok(Json(view(&state).await?))
}

/// ✕ on the 대시보드's notice about the empty address: it stays closed until an address is saved
/// and taken away again.
#[vespera::route(post, path = "/external-url/dismiss", tags = ["settings"])]
pub async fn dismiss_external_url_notice(State(state): State<AppState>) -> ApiResult<SettingsView> {
    settings::put(&state.db, EXTERNAL_URL_NOTICE_KEY, &true).await?;
    Ok(Json(view(&state).await?))
}

/// What answered at the 외부 접속 주소 (SCR-13-7, 13-7-3, 13-7-4).
#[derive(Debug, Clone, Copy, Serialize, Schema, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum Reach {
    /// This server.
    Reachable,
    /// Nothing this server could reach; from outside it may still open.
    Unreachable,
    /// Another Devup24: its 설치 번호 differs.
    OtherServer,
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct ExternalUrlCheck {
    pub result: Reach,
    pub checked_at: DateTime<Utc>,
}

async fn reach(origin: &str, own_id: &str) -> Reach {
    if cfg!(feature = "demo") {
        return Reach::Reachable;
    }
    let ask = async {
        reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(10))
            .build()
            .ok()?
            .get(format!("{origin}/api/health"))
            .send()
            .await
            .ok()?
            .error_for_status()
            .ok()?
            .json::<Health>()
            .await
            .ok()
    };
    match ask.await {
        Some(health) if health.install_id == own_id => Reach::Reachable,
        Some(_) => Reach::OtherServer,
        None => Reach::Unreachable,
    }
}

/// [연결 확인]: asks the address for /api/health. Nothing is saved, and an address that does not
/// answer can be saved too.
#[vespera::route(post, path = "/external-url/check", tags = ["settings"], error_status = [422])]
pub async fn check_external_url(
    State(state): State<AppState>,
    Validated(Json(input)): Validated<Json<ExternalUrlInput>>,
) -> ApiResult<ExternalUrlCheck> {
    let origin = origin_of(input.url.as_deref().unwrap_or_default())?;
    let own_id = settings::install_id(&state.db).await?;
    Ok(Json(ExternalUrlCheck {
        result: reach(&origin, &own_id).await,
        checked_at: Utc::now(),
    }))
}

#[derive(Debug, Deserialize, Schema, Validate)]
#[serde(rename_all = "camelCase")]
pub struct SmtpInput {
    #[garde(length(chars, min = 1, max = 255))]
    pub host: String,
    #[garde(range(min = 1))]
    pub port: u16,
    #[garde(skip)]
    pub security: SmtpSecurity,
    #[garde(length(max = 255))]
    pub username: Option<String>,
    /// Omit to keep the saved password.
    #[garde(length(max = 1024))]
    pub password: Option<String>,
    /// e.g. "Devup24 <alerts@example.com>"
    #[garde(length(chars, min = 3, max = 255))]
    pub from: String,
}

#[vespera::route(put, path = "/smtp", tags = ["settings"], error_status = [422])]
pub async fn put_smtp(
    State(state): State<AppState>,
    Validated(Json(input)): Validated<Json<SmtpInput>>,
) -> ApiResult<SettingsView> {
    if input.from.parse::<lettre::message::Mailbox>().is_err() {
        return Err(ApiError::invalid("보내는 주소 형식이 틀렸습니다"));
    }
    let previous = settings::smtp(&state.db).await?;
    // One that cannot be read any more is not dropped in silence: mail would stop signing in.
    if input.password.is_none()
        && previous.as_ref().is_some_and(|p| p.password_lost)
        && input
            .username
            .as_deref()
            .is_some_and(|u| !u.trim().is_empty())
    {
        return Err(ApiError::invalid("메일 비밀번호를 다시 넣어 주세요"));
    }
    let password = match input.password {
        Some(p) => Some(p).filter(|p| !p.is_empty()),
        None => previous.and_then(|p| p.password),
    };
    let value = SmtpSettings {
        host: input.host.trim().to_string(),
        port: input.port,
        security: input.security,
        username: input
            .username
            .map(|u| u.trim().to_string())
            .filter(|u| !u.is_empty()),
        password,
        from: input.from.trim().to_string(),
        password_lost: false,
    };
    settings::put_smtp(&state.db, &value).await?;
    Ok(Json(view(&state).await?))
}

/// A turn of 오래된 기록 정리 that failed (13-4-2).
#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct CleanupFailure {
    pub at: DateTime<Utc>,
    pub next_at: DateTime<Utc>,
    pub reason: CleanupReason,
    /// Not done for 24 hours: the dashboard tells of it too.
    pub overdue: bool,
}

/// 설정 > 데이터 (SCR-13-4).
#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct DataView {
    /// 확인 기록 보관 기간.
    pub check_days: i64,
    /// 요약 보관 기간, also of 장애 이력 and 발송 기록: 365, 730, 1095 or 1825.
    pub summary_days: i64,
    /// 데이터 용량; null when it cannot be told.
    pub bytes: Option<i64>,
    /// Kept in Postgres: 백업 is another one.
    pub postgres: bool,
    /// The last time 오래된 기록 정리 was done; null: never yet.
    pub cleaned_at: Option<DateTime<Utc>>,
    /// 확인 기록 it deleted then.
    pub checks_deleted: u64,
    /// The last turn failed.
    pub failure: Option<CleanupFailure>,
}

#[vespera::route(get, path = "/data", tags = ["settings"])]
pub async fn data(State(state): State<AppState>) -> ApiResult<DataView> {
    let retention: Retention = settings::get(&state.db, RETENTION_KEY)
        .await?
        .unwrap_or_default();
    let (check_days, summary_days) = retention.days();
    let outcome = state.engine.cleanup().await?;
    let overdue = outcome.overdue(Utc::now());
    Ok(Json(DataView {
        check_days,
        summary_days,
        bytes: cleanup::data_bytes(&state.db).await,
        postgres: state.db.get_database_backend() == DbBackend::Postgres,
        cleaned_at: outcome.succeeded_at,
        checks_deleted: outcome.checks_deleted,
        failure: outcome.failure.map(|f| CleanupFailure {
            at: f.at,
            next_at: f.at + Duration::seconds(cleanup::EVERY_SECS.cast_signed()),
            reason: f.reason,
            overdue,
        }),
    }))
}

#[derive(Debug, Deserialize, Schema, Validate)]
#[serde(rename_all = "camelCase")]
pub struct RetentionInput {
    #[garde(range(min = 7, max = 730))]
    pub check_days: i64,
    /// 365, 730, 1095 or 1825, and never fewer than check_days.
    #[garde(range(min = 365, max = 1825))]
    pub summary_days: i64,
}

/// Both 보관 기간 at once. What is past them goes at the next turn, within the hour.
#[vespera::route(put, path = "/retention", tags = ["settings"], error_status = [422])]
pub async fn put_retention(
    State(state): State<AppState>,
    Validated(Json(input)): Validated<Json<RetentionInput>>,
) -> ApiResult<DataView> {
    if !Retention::SUMMARY_DAYS.contains(&input.summary_days) {
        return Err(ApiError::invalid(
            "요약 보관 기간은 1년, 2년, 3년, 5년 가운데 하나입니다",
        ));
    }
    if input.summary_days < input.check_days {
        return Err(ApiError::invalid(
            "요약 보관 기간은 확인 기록 보관 기간보다 짧게 정할 수 없습니다",
        ));
    }
    let retention = Retention {
        check_days: input.check_days,
        summary_days: input.summary_days,
    };
    settings::put(&state.db, RETENTION_KEY, &retention).await?;
    data(State(state)).await
}

#[derive(Debug, Deserialize, Schema, Validate)]
#[serde(rename_all = "camelCase")]
pub struct MailTestInput {
    #[garde(length(chars, min = 3, max = 255))]
    pub to: String,
}

#[vespera::route(post, path = "/smtp/test", tags = ["settings"], error_status = [422])]
pub async fn test_smtp(
    State(state): State<AppState>,
    Validated(Json(input)): Validated<Json<MailTestInput>>,
) -> ApiResult<SendResult> {
    let Some(smtp) = settings::smtp(&state.db).await? else {
        return Err(ApiError::invalid("메일 서버(SMTP)를 먼저 저장해 주세요"));
    };
    let result = send_mail(
        &smtp,
        std::slice::from_ref(&input.to),
        "[시험] Devup24 메일 설정",
        "메일 서버 설정이 맞는지 확인하는 시험 메일입니다.".to_string(),
    )
    .await;
    Ok(Json(match result {
        Ok(()) => SendResult {
            ok: true,
            message: "시험 메일을 보냈습니다".to_string(),
            hint: Some("받은 편지함에서 [시험] 메일을 확인해 주세요.".to_string()),
            reason: None,
            field: None,
            stopped_at: None,
            retry_after_seconds: 0,
        },
        Err(e) => {
            // The SMTP server's own words stay in the log; the screen gets Korean.
            say_err!("[settings] test mail failed: {e}");
            let f = crate::notify::failure::describe(&e);
            SendResult {
                ok: false,
                message: f.title,
                hint: Some(f.hint),
                reason: Some(f.reason),
                field: None,
                stopped_at: None,
                retry_after_seconds: 0,
            }
        }
    }))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::services::summaries::testing::{self, state};
    use rstest::rstest;
    use vespera::axum::Router;
    use vespera::axum::routing::get;

    fn input(url: Option<&str>) -> Validated<Json<ExternalUrlInput>> {
        Validated(Json(ExternalUrlInput {
            url: url.map(str::to_string),
        }))
    }

    #[tokio::test]
    async fn the_external_address_is_kept_as_an_origin_until_it_is_emptied() {
        let state = state().await;
        testing::monitor(&state.db).await;
        let Json(saved) = put_external_url(
            State(state.clone()),
            input(Some(" https://monitor.devfive.kr/ ")),
        )
        .await
        .unwrap();
        assert_eq!(
            saved.external_url.as_deref(),
            Some("https://monitor.devfive.kr")
        );
        assert_eq!(saved.heartbeat_count, 1);
        put_external_url(State(state.clone()), input(Some("https://a.com/x")))
            .await
            .unwrap_err();
        // A refused address leaves the saved one.
        let Json(kept) = get_all(State(state.clone())).await.unwrap();
        assert_eq!(kept.external_url, saved.external_url);
        let Json(emptied) = put_external_url(State(state), input(Some(" ")))
            .await
            .unwrap();
        assert_eq!(emptied.external_url, None);
    }

    #[rstest]
    #[case::shorter(30, 365, true)]
    #[case::both_at_two_years(730, 730, true)]
    #[case::summaries_shorter(730, 365, false)]
    #[case::not_a_choice(90, 400, false)]
    #[tokio::test]
    async fn both_periods_are_saved_together(
        #[case] check_days: i64,
        #[case] summary_days: i64,
        #[case] taken: bool,
    ) {
        let state = state().await;
        let Json(first) = data(State(state.clone())).await.unwrap();
        assert_eq!((first.check_days, first.summary_days), (90, 730));
        assert!(first.bytes.is_some_and(|b| b > 0) && !first.postgres);
        assert!(first.cleaned_at.is_none() && first.failure.is_none());
        let input = RetentionInput {
            check_days,
            summary_days,
        };
        let saved = put_retention(State(state.clone()), Validated(Json(input))).await;
        assert_eq!(saved.is_ok(), taken);
        let Json(now) = data(State(state)).await.unwrap();
        let expected = if taken {
            (check_days, summary_days)
        } else {
            (90, 730)
        };
        assert_eq!((now.check_days, now.summary_days), expected);
    }

    /// Saved by a version that had only the first of the two.
    #[tokio::test]
    async fn an_older_setting_keeps_its_days() {
        let state = state().await;
        let old = serde_json::json!({ "checkDays": 30 });
        settings::put(&state.db, RETENTION_KEY, &old).await.unwrap();
        let Json(now) = data(State(state)).await.unwrap();
        assert_eq!((now.check_days, now.summary_days), (30, 730));
    }

    #[tokio::test]
    async fn the_notice_stays_closed_until_an_address_comes_and_goes() {
        let state = state().await;
        let shown = async || {
            get_all(State(state.clone()))
                .await
                .unwrap()
                .0
                .external_url_notice
        };
        let save = async |url| {
            let _ = put_external_url(State(state.clone()), input(url))
                .await
                .unwrap();
        };
        assert!(shown().await, "nothing was ever saved");
        let Json(closed) = dismiss_external_url_notice(State(state.clone()))
            .await
            .unwrap();
        assert!(!closed.external_url_notice);
        save(None).await;
        assert!(!shown().await, "saving it empty changes nothing");
        save(Some("https://a.com")).await;
        assert!(!shown().await, "there is an address");
        save(None).await;
        assert!(shown().await, "taken away again");
    }

    /// A server answering /api/health with `body`.
    async fn serve(body: String) -> String {
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let address = listener.local_addr().unwrap();
        let app = Router::new().route(
            "/api/health",
            get(move || {
                let body = body.clone();
                async move { body }
            }),
        );
        tokio::spawn(async move { vespera::axum::serve(listener, app).await });
        format!("http://{address}")
    }

    #[rstest]
    #[case::path(Some("https://a.com/x"), "external_url_path")]
    #[case::shape(Some("a.com"), "invalid_input")]
    #[case::empty(None, "invalid_input")]
    #[tokio::test]
    async fn the_check_refuses(#[case] url: Option<&str>, #[case] code: &str) {
        let refused = check_external_url(State(state().await), input(url)).await;
        assert_eq!(refused.unwrap_err().code, code);
    }

    #[rstest]
    #[case::this_server(r#"{"status":"ok","installId":"a1"}"#, Reach::Reachable)]
    #[case::another_devup24(r#"{"status":"ok","installId":"b2"}"#, Reach::OtherServer)]
    #[case::something_else("<html>", Reach::Unreachable)]
    #[tokio::test]
    async fn the_check_reads_who_answers(#[case] body: &str, #[case] expected: Reach) {
        let origin = serve(body.to_string()).await;
        assert_eq!(reach(&origin, "a1").await, expected);
    }

    #[tokio::test]
    async fn the_check_says_when_nobody_answers() {
        assert_eq!(reach("http://127.0.0.1:1", "a1").await, Reach::Unreachable);
    }
}
