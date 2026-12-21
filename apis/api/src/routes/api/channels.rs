//! Notification channels (SCR-07): Slack, JANDI, e-mail. Secrets are never returned.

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
use crate::models::{customer, monitor_channel};
use crate::notify::{Alert, AlertKind};
use crate::routes::api::monitors::Deleted;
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
    /// Masked webhook (last 4 characters) or recipient list.
    pub destination: String,
    pub is_default: bool,
    pub monitor_count: i64,
    pub last_sent_at: Option<DateTime<Utc>>,
    pub last_success: Option<bool>,
}

pub fn mask_webhook(url: &str) -> String {
    let host = url
        .strip_prefix("https://")
        .and_then(|r| r.split('/').next())
        .unwrap_or("webhook");
    let tail: String = url
        .chars()
        .rev()
        .take(4)
        .collect::<Vec<_>>()
        .into_iter()
        .rev()
        .collect();
    format!("https://{host}/…{tail}")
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
            .map(mask_webhook)
            .unwrap_or_default(),
    }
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

/// Builds the stored config, keeping the previous webhook when none is sent on update.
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
            let url = match input
                .webhook_url
                .as_deref()
                .map(str::trim)
                .filter(|u| !u.is_empty())
            {
                Some(u) => u.to_string(),
                None => previous
                    .and_then(|p| p.get("webhookUrl"))
                    .and_then(Value::as_str)
                    .map(str::to_string)
                    .ok_or_else(|| ApiError::invalid("웹훅 주소를 입력해 주세요"))?,
            };
            if !url.starts_with("https://") {
                return Err(ApiError::invalid("웹훅 주소는 https://로 시작합니다"));
            }
            Ok(json!({ "webhookUrl": url }))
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
    Ok(ChannelItem {
        destination: destination(&c),
        last_sent_at: last.as_ref().map(|l| l.sent_at.with_timezone(&Utc)),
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
    pub message: String,
}

/// SCR-07-5: send a test message and record it.
#[vespera::route(post, path = "/{id}/test", tags = ["channels"], error_status = [404])]
pub async fn test(State(state): State<AppState>, Path(id): Path<i32>) -> ApiResult<SendResult> {
    let c = notification_channel::Entity::find_by_id(id)
        .one(&state.db)
        .await?
        .ok_or_else(|| ApiError::not_found("알림 채널"))?;
    let alert = Alert {
        kind: AlertKind::Test,
        monitor_id: None,
        monitor_name: c.name.clone(),
        target: None,
        message: None,
        incident_id: None,
        at: Utc::now(),
    };
    let result = state.engine.notifier().send(&c, &alert).await;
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
    Ok(Json(match result {
        Ok(()) => SendResult {
            ok: true,
            message: "시험 알림을 보냈습니다".to_string(),
        },
        Err(e) => SendResult {
            ok: false,
            message: e,
        },
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn webhook_is_masked() {
        assert_eq!(
            mask_webhook("https://hooks.slack.com/services/T000/B000/XXXXabcd"),
            "https://hooks.slack.com/…abcd"
        );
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
}
