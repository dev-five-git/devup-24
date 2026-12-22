//! Notification channels (SCR-07): Slack, JANDI, e-mail. Secrets are never returned.

use std::collections::HashMap;
use std::sync::{LazyLock, Mutex};
use std::time::{Duration, Instant};

use chrono::{DateTime, Utc};
use garde::Validate;
use sea_orm::{
    ActiveModelTrait, ColumnTrait, EntityTrait, IntoActiveModel, QueryFilter, QueryOrder, Set,
};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use vespera::Schema;
use vespera::Validated;
use vespera::axum::Json;
use vespera::axum::extract::{Path, Query, State};

use crate::error::{ApiError, ApiResult};
use crate::models::notification_channel::{self, NotificationKind};
use crate::models::notification_log::{self, NotificationEvent};
use crate::models::{customer, monitor, monitor_channel};
use crate::notify::failure::describe;
use crate::notify::{Alert, AlertKind};
use crate::routes::api::monitors::Deleted;
use crate::services::secrets::{self, Secret};
use crate::services::settings;
use crate::utils::AppState;

#[derive(Debug, Deserialize, Schema, Validate)]
#[serde(rename_all = "camelCase")]
pub struct ChannelInput {
    #[garde(range(min = 1))]
    pub customer_id: i32,
    #[garde(length(chars, min = 1, max = 100))]
    pub name: String,
    #[garde(skip)]
    pub kind: NotificationKind,
    /// Slack/JANDI incoming webhook. On update, omit to keep the saved one.
    #[garde(length(max = 2048))]
    pub webhook_url: Option<String>,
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
    pub kind: NotificationKind,
    /// Masked webhook (its first 4 secret characters) or recipient list.
    pub destination: String,
    /// 보낼 수 없음: its webhook, or for 메일 the mail server's password, cannot be read any more.
    pub secret_lost: bool,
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
/// 4 characters of it (명세 11:17348 저장하면 앞 4자리만 보입니다).
pub fn mask_webhook(url: &str) -> String {
    let start = SECRET_AFTER
        .iter()
        .find(|p| url.starts_with(*p))
        .map(|p| p.len())
        .or_else(|| {
            let after_scheme = url.find("://").map_or(0, |i| i + 3);
            url[after_scheme..].find('/').map(|i| after_scheme + i + 1)
        })
        .unwrap_or(url.len());
    let shown: String = url[start..].chars().take(4).collect();
    format!("{}{shown}…", &url[..start])
}

fn destination(c: &notification_channel::Model) -> String {
    match c.kind {
        NotificationKind::Email => c
            .config
            .get("to")
            .and_then(Value::as_array)
            .map(|a| {
                a.iter()
                    .filter_map(Value::as_str)
                    .collect::<Vec<_>>()
                    .join(", ")
            })
            .unwrap_or_default(),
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

/// The stored webhook is of another key (secret.key).
pub fn webhook_lost(c: &notification_channel::Model) -> bool {
    c.config
        .get("webhookUrl")
        .and_then(Value::as_str)
        .is_some_and(|url| secrets::open(Secret::Webhook, url).is_err())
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

/// Builds the stored config, its webhook sealed; the previous one stays when none is sent on
/// update.
fn build_config(input: &ChannelInput, previous: Option<&Value>) -> Result<Value, ApiError> {
    match input.kind {
        NotificationKind::Email => {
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
        NotificationKind::Slack | NotificationKind::Jandi => {
            let stored = match typed_webhook(input) {
                Some(u) if u.starts_with("https://") => secrets::seal(Secret::Webhook, u),
                Some(_) => {
                    return Err(ApiError::invalid("웹훅 주소는 https://로 시작합니다"));
                }
                None => previous
                    .and_then(|p| p.get("webhookUrl"))
                    .and_then(Value::as_str)
                    // One that cannot be read any more is no address to keep.
                    .filter(|sealed| secrets::open(Secret::Webhook, sealed).is_ok())
                    .map(str::to_string)
                    .ok_or_else(|| ApiError::invalid("웹훅 주소를 입력해 주세요"))?,
            };
            Ok(json!({ "webhookUrl": stored }))
        }
    }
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
    let secret_lost = match c.kind {
        NotificationKind::Email => settings::smtp(&state.db)
            .await?
            .is_some_and(|s| s.password_lost),
        _ => webhook_lost(&c),
    };
    Ok(ChannelItem {
        secret_lost,
        destination: destination(&c),
        last_sent_at: last.as_ref().map(|l| l.sent_at.with_timezone(&Utc)),
        last_reason: last
            .as_ref()
            .filter(|l| !l.success)
            .map(|l| describe(l.error.as_deref().unwrap_or_default()).reason),
        last_success: last.map(|l| l.success),
        id: c.id,
        customer_id: c.customer_id,
        name: c.name,
        kind: c.kind,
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

#[vespera::route(post, tags = ["channels"], error_status = [404, 422])]
pub async fn create(
    State(state): State<AppState>,
    Validated(Json(input)): Validated<Json<ChannelInput>>,
) -> ApiResult<ChannelItem> {
    customer::Entity::find_by_id(input.customer_id)
        .one(&state.db)
        .await?
        .ok_or_else(|| ApiError::not_found("고객"))?;
    let config = build_config(&input, None)?;
    let c = notification_channel::ActiveModel {
        customer_id: Set(input.customer_id),
        name: Set(input.name.trim().to_string()),
        kind: Set(input.kind),
        config: Set(config),
        is_default: Set(input.is_default),
        created_at: Set(Utc::now().fixed_offset()),
        ..Default::default()
    }
    .insert(&state.db)
    .await?;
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
    if c.customer_id != input.customer_id {
        return Err(ApiError::invalid("알림 채널의 고객은 바꿀 수 없습니다"));
    }
    let previous = (c.kind == input.kind).then(|| c.config.clone());
    let config = build_config(&input, previous.as_ref())?;
    let mut am = c.into_active_model();
    am.name = Set(input.name.trim().to_string());
    am.kind = Set(input.kind);
    am.config = Set(config);
    am.is_default = Set(input.is_default);
    am.updated_at = Set(Some(Utc::now().fixed_offset()));
    let c = am.update(&state.db).await?;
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
        kind: AlertKind::Test,
        monitor_id: None,
        monitor_name: c.name.clone(),
        target: None,
        message: None,
        incident_id: None,
        at: Utc::now(),
    };
    let result = state.engine.notifier().send(c, &alert).await;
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
            hint: Some("받은 곳에서 [시험]이 붙은 메시지를 확인해 주세요.".to_string()),
            reason: None,
            retry_after_seconds: wait,
        },
        Err(e) => {
            let f = describe(&e);
            SendResult {
                ok: false,
                message: f.title,
                hint: Some(f.hint),
                reason: Some(f.reason),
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
            .filter(|p| p.kind == input.channel.kind)
            .map(|p| &p.config),
    )?;
    let key = match input.id {
        Some(id) => format!("id:{id}"),
        // What was typed: the sealed text differs every time.
        None => match typed_webhook(&input.channel) {
            Some(url) => format!("new:{url}"),
            None => format!("new:{config}"),
        },
    };
    take_turn(&key, Instant::now()).map_err(too_soon)?;
    let c = notification_channel::Model {
        id: input.id.unwrap_or(0),
        customer_id: input.channel.customer_id,
        name: input.channel.name.trim().to_string(),
        kind: input.channel.kind.clone(),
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

    #[test]
    fn update_keeps_previous_webhook() {
        let input = ChannelInput {
            customer_id: 1,
            name: "x".into(),
            kind: NotificationKind::Slack,
            webhook_url: None,
            email_to: vec![],
            is_default: false,
        };
        let prev = json!({"webhookUrl": "https://hooks.slack.com/a"});
        assert_eq!(build_config(&input, Some(&prev)).unwrap(), prev);
        assert!(build_config(&input, None).is_err());
    }

    #[test]
    fn a_typed_webhook_is_stored_sealed_and_shown_masked() {
        let input = ChannelInput {
            customer_id: 1,
            name: "x".into(),
            kind: NotificationKind::Slack,
            webhook_url: Some(" https://hooks.slack.com/services/T03K9/B000/XXXXabcd ".into()),
            email_to: vec![],
            is_default: false,
        };
        let config = build_config(&input, None).unwrap();
        assert!(!config.to_string().contains("hooks.slack.com"));
        let shown = |config: Value| {
            destination(&notification_channel::Model {
                id: 1,
                customer_id: 1,
                name: "x".into(),
                kind: NotificationKind::Slack,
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
