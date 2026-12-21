//! Install settings (SCR-13): language, time zone, e-mail server and data retention.

use garde::Validate;
use serde::{Deserialize, Serialize};
use vespera::Schema;
use vespera::Validated;
use vespera::axum::Json;
use vespera::axum::extract::State;

use crate::error::{ApiError, ApiResult};
use crate::notify::send_mail;
use crate::routes::api::channels::SendResult;
use crate::services::settings::{
    self, GENERAL_KEY, General, Language, RETENTION_KEY, Retention, SMTP_KEY, SmtpSecurity,
    SmtpSettings, valid_timezone,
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
    pub from: String,
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct SettingsView {
    pub language: Language,
    /// IANA time zone used to show times.
    pub timezone: String,
    pub smtp: Option<SmtpView>,
    /// Check results older than this are deleted hourly.
    pub retention_days: i64,
}

async fn view(state: &AppState) -> Result<SettingsView, ApiError> {
    let smtp: Option<SmtpSettings> = settings::get(&state.db, SMTP_KEY).await?;
    let retention: Retention = settings::get(&state.db, RETENTION_KEY)
        .await?
        .unwrap_or_default();
    let general: General = settings::get(&state.db, GENERAL_KEY)
        .await?
        .unwrap_or_default();
    Ok(SettingsView {
        language: general.language,
        timezone: general.timezone,
        smtp: smtp.map(|s| SmtpView {
            has_password: s.password.as_deref().is_some_and(|p| !p.is_empty()),
            host: s.host,
            port: s.port,
            security: s.security,
            username: s.username,
            from: s.from,
        }),
        retention_days: retention.check_days,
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
    let previous: Option<SmtpSettings> = settings::get(&state.db, SMTP_KEY).await?;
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
    };
    settings::put(&state.db, SMTP_KEY, &value).await?;
    Ok(Json(view(&state).await?))
}

#[derive(Debug, Deserialize, Schema, Validate)]
#[serde(rename_all = "camelCase")]
pub struct RetentionInput {
    #[garde(range(min = 7, max = 730))]
    pub check_days: i64,
}

#[vespera::route(put, path = "/retention", tags = ["settings"], error_status = [422])]
pub async fn put_retention(
    State(state): State<AppState>,
    Validated(Json(input)): Validated<Json<RetentionInput>>,
) -> ApiResult<SettingsView> {
    settings::put(
        &state.db,
        RETENTION_KEY,
        &Retention {
            check_days: input.check_days,
        },
    )
    .await?;
    Ok(Json(view(&state).await?))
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
    let Some(smtp) = settings::get::<_, SmtpSettings>(&state.db, SMTP_KEY).await? else {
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
            retry_after_seconds: 0,
            fix_in_settings: false,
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
                retry_after_seconds: 0,
                fix_in_settings: f.in_settings,
            }
        }
    }))
}
