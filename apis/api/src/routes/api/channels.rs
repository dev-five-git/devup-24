//! Notification channels (SCR-07): Slack, JANDI, e-mail, webhooks. Secrets are never returned.

use std::collections::{BTreeMap, HashMap};
use std::sync::{LazyLock, Mutex};
use std::time::{Duration, Instant};

use chrono::{DateTime, Utc};
use garde::Validate;
use sea_orm::{
    ActiveModelTrait, ColumnTrait, ConnectionTrait, EntityTrait, IntoActiveModel, QueryFilter,
    QueryOrder, Set,
};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use vespera::Schema;
use vespera::Validated;
use vespera::axum::Json;
use vespera::axum::extract::{Path, Query, State};

use crate::error::{ApiError, ApiResult};
use crate::models::notification_channel;
use crate::models::notification_log::{self, NotificationEvent};
use crate::models::{customer, monitor, monitor_channel};
use crate::notify::failure::{InQuestion, describe, in_question};
use crate::notify::kind::ChannelKind;
use crate::notify::naver_works::{self, Account, Saved, Step, stopped_at};
use crate::notify::{Alert, AlertKind, recipients, webhook};
use crate::routes::api::monitors::Deleted;
use crate::services::headers;
use crate::services::secrets::{self, Secret};
use crate::services::settings;
use crate::utils::AppState;

/// 네이버웍스 (SCR-07-4): the app and its bot in the Developer Console, and the 메시지방.
#[derive(Debug, Deserialize, Schema, Validate)]
#[serde(rename_all = "camelCase")]
pub struct NaverWorksInput {
    #[garde(length(max = 200))]
    pub client_id: String,
    /// On update, omit to keep the saved one.
    #[garde(length(max = 200))]
    pub client_secret: Option<String>,
    #[garde(length(max = 200))]
    pub service_account: String,
    #[garde(length(max = 20))]
    pub bot_id: String,
    #[garde(length(max = 200))]
    pub channel_id: String,
    /// What is in the .key file. On update, omit to keep the saved one.
    #[garde(length(max = 16384))]
    pub private_key: Option<String>,
}

#[derive(Debug, Deserialize, Schema, Validate)]
#[serde(rename_all = "camelCase")]
pub struct ChannelInput {
    #[garde(range(min = 1))]
    pub customer_id: i32,
    #[garde(length(chars, min = 1, max = 100))]
    pub name: String,
    #[garde(skip)]
    pub kind: ChannelKind,
    #[garde(dive)]
    pub naver_works: Option<NaverWorksInput>,
    /// Slack/JANDI incoming webhook, or where a 웹훅 sends to. On update, omit to keep the saved one.
    #[garde(length(max = 2048))]
    pub webhook_url: Option<String>,
    /// 웹훅: sent with every alert. Dots stand for the saved value of the same name.
    #[garde(skip)]
    pub request_headers: Option<BTreeMap<String, String>>,
    /// E-mail recipients.
    #[serde(default)]
    #[garde(length(max = 20))]
    pub email_to: Vec<String>,
    #[serde(default)]
    #[garde(skip)]
    pub is_default: bool,
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct ChannelItem {
    pub id: i32,
    pub customer_id: i32,
    pub name: String,
    pub kind: ChannelKind,
    /// Masked webhook (its first 4 secret characters), recipient list, or the 메시지방's ID.
    pub destination: String,
    /// 이메일: the recipients, as they are sent. Empty for the other kinds.
    pub email_to: Vec<String>,
    /// 웹훅: the names of its headers, every value as dots. Empty for the other kinds.
    pub request_headers: BTreeMap<String, String>,
    /// 네이버웍스: what its edit window shows; the secrets are never told.
    pub naver_works: Option<Saved>,
    /// 보낼 수 없음: its webhook or 네이버웍스 values, or for 메일 the mail server's password, cannot
    /// be read any more.
    pub secret_lost: bool,
    /// With secretLost: there never was one here, it came in a 설정 파일 without it.
    pub secret_empty: bool,
    pub is_default: bool,
    pub monitor_count: i64,
    pub last_sent_at: Option<DateTime<Utc>>,
    pub last_success: Option<bool>,
    /// The last send failed: why, in short Korean (채널을 찾을 수 없음).
    pub last_reason: Option<String>,
}

/// Where the secret part of a webhook starts, by service; elsewhere it is the whole path.
const SECRET_AFTER: [&str; 2] = [
    "https://hooks.slack.com/services/",
    "https://wh.jandi.com/connect-api/webhook/",
];

/// "https://hooks.slack.com/services/T03K…": the address up to its secret part and the first
/// 4 characters of it (명세 11:17348 저장하면 앞 4자리만 보입니다). The secret may come right after the
/// server (https://a.kr?token=…), or before it (https://name:password@a.kr): neither is shown.
pub fn mask_webhook(url: &str) -> String {
    if let Some(prefix) = SECRET_AFTER.iter().find(|p| url.starts_with(*p)) {
        let shown: String = url[prefix.len()..].chars().take(4).collect();
        return format!("{prefix}{shown}…");
    }
    let (scheme, rest) = url.split_once("://").unwrap_or(("", url));
    let ends = rest.find(['/', '?', '#']).unwrap_or(rest.len());
    let (server, after) = rest.split_at(ends);
    let server = match server.rsplit_once('@') {
        Some((_, server)) => format!("…@{server}"),
        None => server.to_string(),
    };
    let mut after = after.chars();
    let shown: String = after.by_ref().take(5).collect();
    format!("{scheme}://{server}{shown}…")
}

fn destination(c: &notification_channel::Model) -> String {
    match ChannelKind::of(c) {
        ChannelKind::NaverWorks => naver_works::saved(&c.config).channel_id,
        ChannelKind::Email => recipients(&c.config).join(", "),
        _ => c
            .config
            .get("webhookUrl")
            .and_then(Value::as_str)
            // One this key does not open shows as nothing; sending says why.
            .and_then(|stored| secrets::open(Secret::Webhook, stored).ok())
            .map(|url| mask_webhook(&url))
            .unwrap_or_default(),
    }
}

/// What the channel sends with was stored with another key (secret.key).
pub fn secret_lost(c: &notification_channel::Model) -> bool {
    if ChannelKind::of(c) == ChannelKind::NaverWorks {
        return naver_works::open_secrets(&c.config).is_err();
    }
    if headers::lost(c.config.get("requestHeaders")).is_some() {
        return true;
    }
    c.config
        .get("webhookUrl")
        .and_then(Value::as_str)
        .is_some_and(|url| secrets::open(Secret::Webhook, url).is_err())
}

/// One of those, whose secret a 설정 파일 came without.
pub fn secret_empty(c: &notification_channel::Model) -> bool {
    if ChannelKind::of(c) == ChannelKind::NaverWorks {
        return naver_works::left_empty(&c.config);
    }
    if headers::lost(c.config.get("requestHeaders")).is_some_and(|l| l.empty) {
        return true;
    }
    c.config
        .get("webhookUrl")
        .and_then(Value::as_str)
        .is_some_and(secrets::is_empty)
}

fn valid_email(s: &str) -> bool {
    let s = s.trim();
    match s.split_once('@') {
        Some((local, domain)) => {
            !local.is_empty()
                && domain.contains('.')
                && !domain.starts_with('.')
                && !domain.ends_with('.')
                && !s.contains(char::is_whitespace)
        }
        None => false,
    }
}

fn typed_webhook(input: &ChannelInput) -> Option<&str> {
    input
        .webhook_url
        .as_deref()
        .map(str::trim)
        .filter(|u| !u.is_empty())
}

/// What becomes of a channel whose secret is neither typed nor saved.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Absent {
    /// The form asks for it.
    Refused,
    /// A 설정 파일 came without it (FR-042): it is asked for afterwards, and one that cannot be read
    /// stays as it is.
    LeftEmpty,
}

/// 네이버웍스: each value typed, or for the two secrets the saved one.
fn build_works(
    typed: Option<&NaverWorksInput>,
    previous: Option<&Value>,
    absent: Absent,
) -> Result<Value, ApiError> {
    let missing = |what: &str| ApiError::invalid(format!("{what} 넣어 주세요"));
    let typed = typed.ok_or_else(|| missing("네이버웍스 정보를"))?;
    let text = |value: &str, what: &str| match value.trim() {
        "" => Err(missing(what)),
        value => Ok(value.to_string()),
    };
    // Those that cannot be read any more are none to keep.
    let saved = previous.and_then(|p| naver_works::open_secrets(p).ok());
    let secret = |value: &Option<String>| {
        value
            .as_deref()
            .map(str::trim)
            .filter(|v| !v.is_empty())
            .map(str::to_string)
    };
    let client_secret =
        secret(&typed.client_secret).or_else(|| saved.as_ref().map(|s| s.0.clone()));
    let private_key = secret(&typed.private_key).or_else(|| saved.map(|s| s.1));
    let left_out = [
        ("clientSecret", client_secret.is_none()),
        ("privateKey", private_key.is_none()),
    ];
    let empty = absent == Absent::LeftEmpty;
    let account = Account {
        client_id: text(&typed.client_id, "Client ID를")?,
        client_secret: client_secret
            .or_else(|| empty.then(String::new))
            .ok_or_else(|| missing("Client Secret을"))?,
        service_account: text(&typed.service_account, "서비스 계정을")?,
        bot_id: text(&typed.bot_id, "봇 ID를")?,
        channel_id: text(&typed.channel_id, "받을 채널 ID를")?,
        private_key: private_key
            .or_else(|| empty.then(String::new))
            .ok_or_else(|| ApiError::invalid("Private Key 파일을 올려 주세요"))?,
    };
    if !account.bot_id.chars().all(|c| c.is_ascii_digit()) {
        return Err(ApiError::invalid("봇 ID는 숫자입니다"));
    }
    // It goes into the address of the request.
    if !account
        .channel_id
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
    {
        return Err(ApiError::invalid("받을 채널 ID를 확인해 주세요"));
    }
    if !account.private_key.is_empty() && !naver_works::is_private_key(&account.private_key) {
        return Err(ApiError::invalid(
            "Private Key 파일이 아닙니다. Developer Console에서 받은 .key 파일을 올려 주세요",
        ));
    }
    let mut config = naver_works::config(&account);
    for (name, _) in left_out.iter().filter(|(_, out)| *out) {
        let stored = previous.and_then(|p| p[*name].as_str());
        config[*name] = json!(stored.unwrap_or(secrets::EMPTY));
    }
    Ok(config)
}

/// Builds the stored config, its webhook sealed; the previous one stays when none is sent on
/// update.
fn build_config(
    input: &ChannelInput,
    previous: Option<&Value>,
    absent: Absent,
) -> Result<Value, ApiError> {
    match input.kind {
        ChannelKind::NaverWorks if !naver_works::offered() => {
            Err(ApiError::invalid(naver_works::NOT_OFFERED))
        }
        ChannelKind::NaverWorks => build_works(input.naver_works.as_ref(), previous, absent),
        ChannelKind::Email => {
            let to: Vec<String> = input
                .email_to
                .iter()
                .map(|e| e.trim().to_string())
                .filter(|e| !e.is_empty())
                .collect();
            if to.is_empty() || !to.iter().all(|e| valid_email(e)) {
                return Err(ApiError::invalid("받는 메일 주소를 확인해 주세요"));
            }
            Ok(json!({ "to": to }))
        }
        ChannelKind::Slack | ChannelKind::Jandi => {
            if typed_webhook(input).is_some_and(|u| !u.starts_with("https://")) {
                return Err(ApiError::invalid("웹훅 주소는 https://로 시작합니다"));
            }
            let stored = address(input, previous, absent, "웹훅 주소를 입력해 주세요")?;
            Ok(json!({ "webhookUrl": stored }))
        }
        ChannelKind::Webhook => {
            if let Some(url) = typed_webhook(input) {
                webhook::check_address(url).map_err(ApiError::invalid)?;
            }
            let typed = input.request_headers.as_ref();
            typed
                .map_or(Ok(()), webhook::check_headers)
                .map_err(ApiError::invalid)?;
            let stored = address(input, previous, absent, "받을 주소를 넣어 주세요")?;
            let had = previous.and_then(|p| p.get("requestHeaders"));
            let sealed = if absent == Absent::LeftEmpty {
                headers::seal_or_empty(typed, had)
            } else {
                let again = |name| ApiError::invalid(format!("‘{name}’ 값을 다시 넣어 주세요"));
                headers::seal(typed, readable(had).as_ref()).map_err(again)?
            };
            Ok(json!({
                "webhookUrl": stored,
                "requestHeaders": sealed.unwrap_or_else(|| json!({})),
            }))
        }
    }
}

/// The address of a webhook, sealed: what is typed, or the saved one.
fn address(
    input: &ChannelInput,
    previous: Option<&Value>,
    absent: Absent,
    ask: &str,
) -> Result<String, ApiError> {
    let saved = previous.and_then(|p| p["webhookUrl"].as_str());
    match typed_webhook(input) {
        Some(url) => Ok(secrets::seal(Secret::Webhook, url)),
        None if absent == Absent::LeftEmpty => Ok(saved.unwrap_or(secrets::EMPTY).to_string()),
        None => saved
            // One that cannot be read any more is no address to keep.
            .filter(|sealed| secrets::open(Secret::Webhook, sealed).is_ok())
            .map(str::to_string)
            .ok_or_else(|| ApiError::invalid(ask)),
    }
}

/// The saved headers that dots may stand for: not one that cannot be read any more.
fn readable(saved: Option<&Value>) -> Option<Value> {
    let kept = saved?.as_object()?.iter().filter(|(_, sealed)| {
        sealed
            .as_str()
            .is_some_and(|s| headers::open_value(s).is_ok())
    });
    Some(Value::Object(
        kept.map(|(n, v)| (n.clone(), v.clone())).collect(),
    ))
}

async fn to_item(
    state: &AppState,
    c: notification_channel::Model,
) -> Result<ChannelItem, ApiError> {
    let monitor_count = monitor_channel::Entity::find()
        .filter(monitor_channel::Column::ChannelId.eq(c.id))
        .all(&state.db)
        .await?
        .len() as i64;
    let last = notification_log::Entity::find()
        .filter(notification_log::Column::ChannelId.eq(c.id))
        .order_by_desc(notification_log::Column::SentAt)
        .one(&state.db)
        .await?;
    let kind = ChannelKind::of(&c);
    let secret_lost = match kind {
        ChannelKind::Email => settings::smtp(&state.db)
            .await?
            .is_some_and(|s| s.password_lost),
        _ => secret_lost(&c),
    };
    Ok(ChannelItem {
        secret_lost,
        secret_empty: secret_empty(&c),
        destination: destination(&c),
        email_to: recipients(&c.config),
        request_headers: headers::all_dotted(c.config.get("requestHeaders")),
        naver_works: (kind == ChannelKind::NaverWorks).then(|| naver_works::saved(&c.config)),
        last_sent_at: last.as_ref().map(|l| l.sent_at.with_timezone(&Utc)),
        last_reason: last
            .as_ref()
            .filter(|l| !l.success)
            .map(|l| describe(l.error.as_deref().unwrap_or_default()).reason),
        last_success: last.map(|l| l.success),
        id: c.id,
        customer_id: c.customer_id,
        name: c.name,
        kind,
        is_default: c.is_default,
        monitor_count,
    })
}

#[derive(Debug, Deserialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct ChannelQuery {
    pub customer_id: Option<i32>,
}

#[vespera::route(get, tags = ["channels"])]
pub async fn list(
    State(state): State<AppState>,
    Query(q): Query<ChannelQuery>,
) -> ApiResult<Vec<ChannelItem>> {
    let mut query = notification_channel::Entity::find();
    if let Some(c) = q.customer_id {
        query = query.filter(notification_channel::Column::CustomerId.eq(c));
    }
    let rows = query
        .order_by_desc(notification_channel::Column::IsDefault)
        .order_by_asc(notification_channel::Column::Name)
        .all(&state.db)
        .await?;
    let mut out = Vec::with_capacity(rows.len());
    for c in rows {
        out.push(to_item(&state, c).await?);
    }
    Ok(Json(out))
}

/// Puts a new channel in.
pub async fn add<C: ConnectionTrait>(
    db: &C,
    input: &ChannelInput,
    absent: Absent,
) -> Result<notification_channel::Model, ApiError> {
    customer::Entity::find_by_id(input.customer_id)
        .one(db)
        .await?
        .ok_or_else(|| ApiError::not_found("고객"))?;
    let config = build_config(input, None, absent)?;
    let (kind, service) = input.kind.stored();
    Ok(notification_channel::ActiveModel {
        customer_id: Set(input.customer_id),
        name: Set(input.name.trim().to_string()),
        kind: Set(kind),
        service: Set(service),
        config: Set(config),
        is_default: Set(input.is_default),
        created_at: Set(Utc::now().fixed_offset()),
        ..Default::default()
    }
    .insert(db)
    .await?)
}

/// Puts what is typed in place of what the channel had; a secret left out stays.
pub async fn change<C: ConnectionTrait>(
    db: &C,
    c: notification_channel::Model,
    input: &ChannelInput,
    absent: Absent,
) -> Result<notification_channel::Model, ApiError> {
    if c.customer_id != input.customer_id {
        return Err(ApiError::invalid("알림 채널의 고객은 바꿀 수 없습니다"));
    }
    let previous = (ChannelKind::of(&c) == input.kind).then(|| c.config.clone());
    let (kind, service) = input.kind.stored();
    let config = build_config(input, previous.as_ref(), absent)?;
    let mut am = c.into_active_model();
    am.name = Set(input.name.trim().to_string());
    am.kind = Set(kind);
    am.service = Set(service);
    am.config = Set(config);
    am.is_default = Set(input.is_default);
    am.updated_at = Set(Some(Utc::now().fixed_offset()));
    Ok(am.update(db).await?)
}

#[vespera::route(post, tags = ["channels"], error_status = [404, 422])]
pub async fn create(
    State(state): State<AppState>,
    Validated(Json(input)): Validated<Json<ChannelInput>>,
) -> ApiResult<ChannelItem> {
    let c = add(&state.db, &input, Absent::Refused).await?;
    Ok(Json(to_item(&state, c).await?))
}

#[vespera::route(put, path = "/{id}", tags = ["channels"], error_status = [404, 422])]
pub async fn update(
    State(state): State<AppState>,
    Path(id): Path<i32>,
    Validated(Json(input)): Validated<Json<ChannelInput>>,
) -> ApiResult<ChannelItem> {
    let c = notification_channel::Entity::find_by_id(id)
        .one(&state.db)
        .await?
        .ok_or_else(|| ApiError::not_found("알림 채널"))?;
    let c = change(&state.db, c, &input, Absent::Refused).await?;
    Ok(Json(to_item(&state, c).await?))
}

#[vespera::route(delete, path = "/{id}", tags = ["channels"], error_status = [404])]
pub async fn delete(State(state): State<AppState>, Path(id): Path<i32>) -> ApiResult<Deleted> {
    let res = notification_channel::Entity::delete_by_id(id)
        .exec(&state.db)
        .await?;
    if res.rows_affected == 0 {
        return Err(ApiError::not_found("알림 채널"));
    }
    Ok(Json(Deleted { id }))
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct SendResult {
    pub ok: bool,
    /// 시험 메시지를 보냈습니다, or why it failed: 채널을 찾을 수 없습니다 (404 channel_not_found).
    pub message: String,
    /// Failed: what to do about it.
    pub hint: Option<String>,
    /// Failed: the short reason the list shows.
    pub reason: Option<String>,
    /// Failed 웹훅: which value to look at (명세 99:22474); null when it is neither.
    pub field: Option<InQuestion>,
    /// 네이버웍스: the step it stopped at (07-4-2); null when the service was not reached.
    pub stopped_at: Option<Step>,
    /// Seconds until this channel can be tried again (10초에 한 번).
    pub retry_after_seconds: i64,
}

/// One test per channel every 10 seconds (명세 11:17348).
pub const TEST_GAP: Duration = Duration::from_secs(10);

static LAST_TEST: LazyLock<Mutex<HashMap<String, Instant>>> =
    LazyLock::new(|| Mutex::new(HashMap::new()));

/// Takes the channel's turn, or says how many seconds remain until it comes.
fn take_turn(key: &str, now: Instant) -> Result<(), i64> {
    let mut last = LAST_TEST
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner);
    last.retain(|_, at| now.duration_since(*at) < TEST_GAP);
    if let Some(at) = last.get(key) {
        let left = TEST_GAP.saturating_sub(now.duration_since(*at));
        return Err(i64::try_from(left.as_secs()).unwrap_or(0) + i64::from(left.subsec_nanos() > 0));
    }
    last.insert(key.to_string(), now);
    Ok(())
}

fn too_soon(seconds: i64) -> ApiError {
    ApiError::new(
        vespera::axum::http::StatusCode::TOO_MANY_REQUESTS,
        "too_soon",
        format!("{seconds}초 뒤에 다시 시험할 수 있습니다"),
    )
    .with_retry_after(seconds)
}

/// Sends the [시험] message to `c` and words the outcome; a saved channel keeps a record.
async fn send_test(
    state: &AppState,
    c: &notification_channel::Model,
    saved: bool,
) -> Result<SendResult, ApiError> {
    let alert = Alert {
        id: Alert::new_id(),
        kind: AlertKind::Test,
        monitor_id: None,
        monitor_name: c.name.clone(),
        target: None,
        message: None,
        incident_id: None,
        at: Utc::now(),
    };
    let result = state.engine.notifier().send(c, &alert, 1).await;
    if saved {
        notification_log::ActiveModel {
            channel_id: Set(Some(c.id)),
            event: Set(NotificationEvent::Test),
            success: Set(result.is_ok()),
            error: Set(result.as_ref().err().cloned()),
            sent_at: Set(Utc::now().fixed_offset()),
            ..Default::default()
        }
        .insert(&state.db)
        .await?;
    }
    let wait = i64::try_from(TEST_GAP.as_secs()).unwrap_or(10);
    Ok(match result {
        Ok(()) => SendResult {
            ok: true,
            message: "시험 메시지를 보냈습니다".to_string(),
            hint: Some(
                if ChannelKind::of(c) == ChannelKind::Webhook {
                    "받은 곳에서 event가 test인 요청을 확인해 주세요."
                } else {
                    "받은 곳에서 [시험]이 붙은 메시지를 확인해 주세요."
                }
                .to_string(),
            ),
            reason: None,
            field: None,
            stopped_at: None,
            retry_after_seconds: wait,
        },
        Err(e) => {
            let f = describe(&e);
            SendResult {
                ok: false,
                message: f.title,
                hint: Some(f.hint),
                reason: Some(f.reason),
                field: in_question(&e),
                stopped_at: stopped_at(&e).filter(|_| !naver_works::out_of_reach(&e)),
                retry_after_seconds: wait,
            }
        }
    })
}

/// SCR-07-5: send a test message to a saved channel and record it.
#[vespera::route(post, path = "/{id}/test", tags = ["channels"], error_status = [404, 429])]
pub async fn test(State(state): State<AppState>, Path(id): Path<i32>) -> ApiResult<SendResult> {
    let c = notification_channel::Entity::find_by_id(id)
        .one(&state.db)
        .await?
        .ok_or_else(|| ApiError::not_found("알림 채널"))?;
    take_turn(&format!("id:{id}"), Instant::now()).map_err(too_soon)?;
    Ok(Json(send_test(&state, &c, true).await?))
}

#[derive(Debug, Deserialize, Schema, Validate)]
#[serde(rename_all = "camelCase")]
pub struct ChannelTryInput {
    /// Editing (07-5): the saved channel, whose webhook is used when none is typed.
    #[garde(skip)]
    pub id: Option<i32>,
    #[garde(dive)]
    pub channel: ChannelInput,
}

/// SCR-07-3 [시험 보내기]: sends with what is typed, without saving (명세 11:17348).
#[vespera::route(post, path = "/try", tags = ["channels"], error_status = [404, 422, 429])]
pub async fn try_send(
    State(state): State<AppState>,
    Validated(Json(input)): Validated<Json<ChannelTryInput>>,
) -> ApiResult<SendResult> {
    let previous = match input.id {
        Some(id) => Some(
            notification_channel::Entity::find_by_id(id)
                .one(&state.db)
                .await?
                .ok_or_else(|| ApiError::not_found("알림 채널"))?,
        ),
        None => None,
    };
    let config = build_config(
        &input.channel,
        previous
            .as_ref()
            .filter(|p| ChannelKind::of(p) == input.channel.kind)
            .map(|p| &p.config),
        Absent::Refused,
    )?;
    let key = match input.id {
        Some(id) => format!("id:{id}"),
        // What was typed: the sealed text differs every time.
        None => match (typed_webhook(&input.channel), &input.channel.naver_works) {
            (_, Some(w)) => format!("new:{}:{}", w.bot_id, w.channel_id),
            (Some(url), _) => format!("new:{url}"),
            _ => format!("new:{config}"),
        },
    };
    take_turn(&key, Instant::now()).map_err(too_soon)?;
    let (kind, service) = input.channel.kind.stored();
    let c = notification_channel::Model {
        id: input.id.unwrap_or(0),
        customer_id: input.channel.customer_id,
        name: input.channel.name.trim().to_string(),
        kind,
        service,
        config,
        is_default: input.channel.is_default,
        created_at: Utc::now().fixed_offset(),
        updated_at: None,
    };
    Ok(Json(send_test(&state, &c, input.id.is_some()).await?))
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct LinkedMonitor {
    pub id: i32,
    pub name: String,
    /// This channel is its only one: deleting it leaves the monitor with nowhere to alert.
    pub only_channel: bool,
}

/// [연결된 감시] (SCR-07) and 07-6 삭제 확인: the monitors alerting through this channel.
#[vespera::route(get, path = "/{id}/monitors", tags = ["channels"], error_status = [404])]
pub async fn monitors(
    State(state): State<AppState>,
    Path(id): Path<i32>,
) -> ApiResult<Vec<LinkedMonitor>> {
    notification_channel::Entity::find_by_id(id)
        .one(&state.db)
        .await?
        .ok_or_else(|| ApiError::not_found("알림 채널"))?;
    let ids: Vec<i32> = monitor_channel::Entity::find()
        .filter(monitor_channel::Column::ChannelId.eq(id))
        .all(&state.db)
        .await?
        .into_iter()
        .map(|l| l.monitor_id)
        .collect();
    if ids.is_empty() {
        return Ok(Json(vec![]));
    }
    let mut counts: HashMap<i32, usize> = HashMap::new();
    for l in monitor_channel::Entity::find()
        .filter(monitor_channel::Column::MonitorId.is_in(ids.clone()))
        .all(&state.db)
        .await?
    {
        *counts.entry(l.monitor_id).or_default() += 1;
    }
    let rows = monitor::Entity::find()
        .filter(monitor::Column::Id.is_in(ids))
        .order_by_asc(monitor::Column::Name)
        .all(&state.db)
        .await?;
    Ok(Json(
        rows.into_iter()
            .map(|m| LinkedMonitor {
                only_channel: counts.get(&m.id).copied().unwrap_or(0) <= 1,
                id: m.id,
                name: m.name,
            })
            .collect(),
    ))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::notification_channel::NotificationKind;
    use crate::services::summaries::testing;

    #[test]
    fn webhook_shows_only_its_first_4_secret_characters() {
        assert_eq!(
            mask_webhook("https://hooks.slack.com/services/T03K9/B000/XXXXabcd"),
            "https://hooks.slack.com/services/T03K…"
        );
        assert_eq!(
            mask_webhook("https://wh.jandi.com/connect-api/webhook/123456/abcdef"),
            "https://wh.jandi.com/connect-api/webhook/1234…"
        );
        assert_eq!(
            mask_webhook("https://example.com/hook/secret"),
            "https://example.com/hook…"
        );
        assert_eq!(mask_webhook("https://example.com"), "https://example.com…");
        // The token right after the server was shown whole, and so was a password (하린 12/23).
        for (url, shown) in [
            ("https://a.kr?token=abcdef", "https://a.kr?toke…"),
            (
                "http://10.0.0.31:8080/alerts",
                "http://10.0.0.31:8080/aler…",
            ),
            ("https://admin:pass@a.kr/devup24", "https://…@a.kr/devu…"),
            ("https://admin:p@ss@a.kr?t=1", "https://…@a.kr?t=1…"),
        ] {
            assert_eq!(mask_webhook(url), shown);
        }
    }

    fn of_webhook(customer_id: i32, url: Option<&str>, headers: &[(&str, &str)]) -> ChannelInput {
        let headers = headers.iter().map(|(n, v)| (n.to_string(), v.to_string()));
        serde_json::from_value(json!({
            "customerId": customer_id, "name": "사내 알림 서버", "kind": "webhook",
            "webhookUrl": url, "requestHeaders": headers.collect::<BTreeMap<_, _>>(),
        }))
        .unwrap()
    }

    /// 07-10-7: the address by its first letters, the headers by their names; dots keep a value.
    #[tokio::test]
    async fn a_webhook_shows_no_secret_and_keeps_what_is_left() {
        let state = testing::state().await;
        let customer = testing::monitor(&state.db).await.customer_id;
        let make = async |input| create(State(state.clone()), Validated(Json(input))).await;
        let secret = [
            ("Authorization", "Bearer k3yV8s2Qw7"),
            ("X-Site-Id", "1024"),
        ];
        let url = "https://hooks.ganada.or.kr/devup24-s3cret";
        let Json(made) = make(of_webhook(customer, Some(url), &secret))
            .await
            .unwrap();
        let shown = serde_json::to_value(&made).unwrap();
        assert_eq!(
            (
                &shown["kind"],
                &shown["destination"],
                &shown["requestHeaders"]
            ),
            (
                &json!("webhook"),
                &json!("https://hooks.ganada.or.kr/devu…"),
                &json!({ "Authorization": "Bearer ••••••••", "X-Site-Id": "••••••••" })
            )
        );
        let stored = async || {
            notification_channel::Entity::find_by_id(made.id)
                .one(&state.db)
                .await
                .unwrap()
                .unwrap()
        };
        for text in [shown.to_string(), stored().await.config.to_string()] {
            for secret in ["s3cret", "k3y", "1024"] {
                assert!(!text.contains(secret), "{text}");
            }
        }
        // Neither typed again; one header is gone, another is new.
        let left = [("authorization", "Bearer ••••••••"), ("X-New", "7")];
        let edit =
            async |input| update(State(state.clone()), Path(made.id), Validated(Json(input))).await;
        let _ = edit(of_webhook(customer, None, &left)).await.unwrap();
        let (to, headers) = webhook::open(&stored().await.config).unwrap();
        assert_eq!(to, url);
        assert_eq!(headers["authorization"], "Bearer k3yV8s2Qw7");
        assert_eq!(headers["x-new"], "7");
        assert!(!headers.contains_key("x-site-id"));
        // Dots of a header that was never there, and an address of another kind.
        let refused = edit(of_webhook(customer, None, &[("X-Other", "••••••••")])).await;
        assert_eq!(
            refused.unwrap_err().message,
            "‘X-Other’ 값을 다시 넣어 주세요"
        );
        let none = make(of_webhook(customer, None, &[])).await;
        assert_eq!(none.unwrap_err().message, "받을 주소를 넣어 주세요");
        let with_a_password = make(of_webhook(customer, Some("https://a:b@a.kr"), &[])).await;
        assert!(
            with_a_password
                .unwrap_err()
                .message
                .starts_with("아이디와 비밀번호는")
        );
    }

    #[test]
    fn a_channel_is_tried_once_every_10_seconds() {
        let start = Instant::now();
        assert_eq!(take_turn("t:a", start), Ok(()));
        assert_eq!(
            take_turn("t:a", start + Duration::from_millis(500)),
            Err(10)
        );
        assert_eq!(take_turn("t:a", start + Duration::from_secs(7)), Err(3));
        assert_eq!(take_turn("t:b", start + Duration::from_secs(7)), Ok(()));
        assert_eq!(take_turn("t:a", start + TEST_GAP), Ok(()));
        assert_eq!(too_soon(3).retry_after_seconds, Some(3));
    }

    #[test]
    fn emails_are_checked() {
        assert!(valid_email("ops@devfive.kr"));
        assert!(!valid_email("ops@devfive"));
        assert!(!valid_email("no-at.kr"));
        assert!(!valid_email("a b@c.kr"));
    }

    fn works(secret: Option<&str>, key: Option<String>) -> NaverWorksInput {
        NaverWorksInput {
            client_id: " Kx3a9QwP7mZ2 ".into(),
            client_secret: secret.map(str::to_string),
            service_account: "abcd1.serviceaccount@devfive.kr".into(),
            bot_id: "2000123".into(),
            channel_id: "a1b2c3d4-0000-1111-2222-333344445555".into(),
            private_key: key,
        }
    }

    fn of_works(customer_id: i32, naver_works: Option<NaverWorksInput>) -> ChannelInput {
        ChannelInput {
            customer_id,
            name: "네이버웍스 운영방".into(),
            kind: ChannelKind::NaverWorks,
            request_headers: None,
            naver_works,
            webhook_url: None,
            email_to: vec![],
            is_default: false,
        }
    }

    /// Neither [저장] nor [시험 보내기] takes one while it is not offered; the others go on.
    #[tokio::test]
    async fn a_naver_works_channel_is_refused_until_it_is_offered() {
        let state = testing::state().await;
        let customer_id = testing::monitor(&state.db).await.customer_id;
        let key = naver_works::testing::key_file();
        let typed = || {
            let works = works(Some("s3cret"), Some(key.clone()));
            of_works(customer_id, Some(works))
        };
        naver_works::testing::OFFERED.set(false);
        let on = || State(state.clone());
        let refused = create(on(), Validated(Json(typed()))).await.unwrap_err();
        assert_eq!(refused.status, 422);
        assert_eq!(refused.message, naver_works::NOT_OFFERED);
        let tried = ChannelTryInput {
            id: None,
            channel: typed(),
        };
        let tried = try_send(on(), Validated(Json(tried))).await.unwrap_err();
        assert_eq!(tried.message, naver_works::NOT_OFFERED);
        let mail = ChannelInput {
            kind: ChannelKind::Email,
            naver_works: None,
            email_to: vec!["ops@example.com".into()],
            ..typed()
        };
        assert!(create(on(), Validated(Json(mail))).await.is_ok());
    }

    /// 네이버웍스 (07-4, 07-4-3): what is told of it has no secret, and an edit without them keeps
    /// the saved ones.
    #[tokio::test]
    async fn a_naver_works_channel_keeps_its_secrets_to_itself() {
        let state = testing::state().await;
        let customer_id = testing::monitor(&state.db).await.customer_id;
        let key = naver_works::testing::key_file();
        let typed = of_works(customer_id, Some(works(Some("s3cret"), Some(key.clone()))));
        let Json(made) = create(State(state.clone()), Validated(Json(typed)))
            .await
            .unwrap();
        assert_eq!(made.kind, ChannelKind::NaverWorks);
        assert_eq!(made.destination, "a1b2c3d4-0000-1111-2222-333344445555");
        let told = serde_json::to_string(&made).unwrap();
        assert!(told.contains("Kx3a9QwP7mZ2"));
        assert!(!told.contains("s3cret") && !told.contains("PRIVATE KEY"));

        let mut edit = works(None, None);
        edit.bot_id = "2000999".into();
        let edit = Validated(Json(of_works(customer_id, Some(edit))));
        let Json(now) = update(State(state.clone()), Path(made.id), edit)
            .await
            .unwrap();
        assert_eq!(now.naver_works.unwrap().bot_id, "2000999");
        let row = notification_channel::Entity::find_by_id(made.id)
            .one(&state.db)
            .await
            .unwrap()
            .unwrap();
        let account = naver_works::account(&row.config).unwrap();
        assert_eq!(
            (account.client_secret.as_str(), account.private_key.trim()),
            ("s3cret", key.trim())
        );

        // Of another secret.key: 보낼 수 없음, and there is nothing to keep.
        let mut config = row.config.clone();
        config["privateKey"] = json!("enc:v1:AAAA");
        let mut am = row.into_active_model();
        am.config = Set(config);
        let lost = am.update(&state.db).await.unwrap();
        assert!(secret_lost(&lost));
        assert!(to_item(&state, lost).await.unwrap().secret_lost);
        let again = Validated(Json(of_works(customer_id, Some(works(None, None)))));
        assert!(update(State(state), Path(made.id), again).await.is_err());
    }

    #[rstest::rstest]
    #[case::nothing(None, "네이버웍스 정보를")]
    #[case::no_secret(Some(works(None, None)), "Client Secret을")]
    #[case::no_key(Some(works(Some("s"), None)), "Private Key 파일을")]
    #[case::another_file(Some(works(Some("s"), Some("hello".into()))), "Private Key 파일이 아닙니다")]
    #[case::bot(Some(NaverWorksInput { bot_id: "bot".into(), ..works(Some("s"), Some("x".into())) }), "봇 ID는 숫자")]
    #[case::channel(Some(NaverWorksInput { channel_id: "a/../b".into(), ..works(Some("s"), Some("x".into())) }), "받을 채널 ID를 확인")]
    fn what_is_missing_is_said(#[case] typed: Option<NaverWorksInput>, #[case] says: &str) {
        let error = build_config(&of_works(1, typed), None, Absent::Refused).unwrap_err();
        assert!(error.message.starts_with(says), "{}", error.message);
    }

    #[test]
    fn update_keeps_previous_webhook() {
        let input = ChannelInput {
            customer_id: 1,
            name: "x".into(),
            kind: ChannelKind::Slack,
            request_headers: None,
            naver_works: None,
            webhook_url: None,
            email_to: vec![],
            is_default: false,
        };
        let prev = json!({"webhookUrl": "https://hooks.slack.com/a"});
        assert_eq!(
            build_config(&input, Some(&prev), Absent::Refused).unwrap(),
            prev
        );
        assert!(build_config(&input, None, Absent::Refused).is_err());
    }

    #[test]
    fn a_typed_webhook_is_stored_sealed_and_shown_masked() {
        let input = ChannelInput {
            customer_id: 1,
            name: "x".into(),
            kind: ChannelKind::Slack,
            request_headers: None,
            naver_works: None,
            webhook_url: Some(" https://hooks.slack.com/services/T03K9/B000/XXXXabcd ".into()),
            email_to: vec![],
            is_default: false,
        };
        let config = build_config(&input, None, Absent::Refused).unwrap();
        assert!(!config.to_string().contains("hooks.slack.com"));
        let shown = |config: Value| {
            destination(&notification_channel::Model {
                id: 1,
                customer_id: 1,
                name: "x".into(),
                kind: NotificationKind::Slack,
                service: None,
                config,
                is_default: false,
                created_at: Utc::now().fixed_offset(),
                updated_at: None,
            })
        };
        assert_eq!(shown(config), "https://hooks.slack.com/services/T03K…");
        assert_eq!(shown(json!({ "webhookUrl": "enc:v1:AAAA" })), "");
    }
}
