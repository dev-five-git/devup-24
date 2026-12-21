//! Incident history and detail with delivery records (SCR-06).

use std::collections::HashMap;

use chrono::{DateTime, Duration, Utc};
use garde::Validate;
use sea_orm::{
    ActiveModelTrait, ColumnTrait, EntityTrait, IntoActiveModel, QueryFilter, QueryOrder,
    QuerySelect, Set,
};
use serde::{Deserialize, Serialize};
use vespera::Schema;
use vespera::Validated;
use vespera::axum::Json;
use vespera::axum::extract::{Path, Query, State};

use crate::error::{ApiError, ApiResult};
use crate::models::notification_channel::{self, NotificationKind};
use crate::models::notification_log::{self, NotificationEvent};
use crate::models::{incident, monitor};
use crate::utils::AppState;

#[derive(Debug, Clone, Deserialize, Serialize, Schema, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum IncidentState {
    Open,
    Resolved,
    All,
}

#[derive(Debug, Deserialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct IncidentQuery {
    pub customer_id: Option<i32>,
    pub monitor_id: Option<i32>,
    /// Look back this many days (1 to 365, default 30).
    pub days: Option<i64>,
    pub state: Option<IncidentState>,
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct IncidentItem {
    pub id: i32,
    pub monitor_id: i32,
    pub monitor_name: String,
    pub started_at: DateTime<Utc>,
    pub resolved_at: Option<DateTime<Utc>>,
    pub duration_seconds: i64,
    pub cause: Option<String>,
    pub note: Option<String>,
}

fn item(i: incident::Model, name: String) -> IncidentItem {
    let started = i.started_at.with_timezone(&Utc);
    let resolved = i.resolved_at.map(|t| t.with_timezone(&Utc));
    IncidentItem {
        duration_seconds: (resolved.unwrap_or_else(Utc::now) - started)
            .num_seconds()
            .max(0),
        id: i.id,
        monitor_id: i.monitor_id,
        monitor_name: name,
        started_at: started,
        resolved_at: resolved,
        cause: i.cause,
        note: i.note,
    }
}

#[vespera::route(get, tags = ["incidents"])]
pub async fn list(
    State(state): State<AppState>,
    Query(q): Query<IncidentQuery>,
) -> ApiResult<Vec<IncidentItem>> {
    let mut mq = monitor::Entity::find();
    if let Some(c) = q.customer_id {
        mq = mq.filter(monitor::Column::CustomerId.eq(c));
    }
    if let Some(m) = q.monitor_id {
        mq = mq.filter(monitor::Column::Id.eq(m));
    }
    let names: HashMap<i32, String> = mq
        .all(&state.db)
        .await?
        .into_iter()
        .map(|m| (m.id, m.name))
        .collect();
    if names.is_empty() {
        return Ok(Json(vec![]));
    }
    let since = Utc::now() - Duration::days(q.days.unwrap_or(30).clamp(1, 365));
    let mut iq = incident::Entity::find()
        .filter(incident::Column::MonitorId.is_in(names.keys().copied().collect::<Vec<_>>()))
        .filter(incident::Column::StartedAt.gte(since.fixed_offset()));
    match q.state.unwrap_or(IncidentState::All) {
        IncidentState::Open => iq = iq.filter(incident::Column::ResolvedAt.is_null()),
        IncidentState::Resolved => iq = iq.filter(incident::Column::ResolvedAt.is_not_null()),
        IncidentState::All => {}
    }
    let rows = iq
        .order_by_desc(incident::Column::StartedAt)
        .limit(500)
        .all(&state.db)
        .await?;
    Ok(Json(
        rows.into_iter()
            .map(|i| {
                let n = names.get(&i.monitor_id).cloned().unwrap_or_default();
                item(i, n)
            })
            .collect(),
    ))
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct DeliveryItem {
    pub channel_name: Option<String>,
    pub channel_kind: Option<NotificationKind>,
    pub event: NotificationEvent,
    pub success: bool,
    pub error: Option<String>,
    pub sent_at: DateTime<Utc>,
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct IncidentDetail {
    pub incident: IncidentItem,
    pub deliveries: Vec<DeliveryItem>,
}

async fn load(state: &AppState, id: i32) -> Result<IncidentDetail, ApiError> {
    let i = incident::Entity::find_by_id(id)
        .one(&state.db)
        .await?
        .ok_or_else(|| ApiError::not_found("장애"))?;
    let name = monitor::Entity::find_by_id(i.monitor_id)
        .one(&state.db)
        .await?
        .map(|m| m.name)
        .unwrap_or_default();
    let logs = notification_log::Entity::find()
        .filter(notification_log::Column::IncidentId.eq(id))
        .order_by_asc(notification_log::Column::SentAt)
        .all(&state.db)
        .await?;
    let channel_ids: Vec<i32> = logs.iter().filter_map(|l| l.channel_id).collect();
    let channels: HashMap<i32, notification_channel::Model> = if channel_ids.is_empty() {
        HashMap::new()
    } else {
        notification_channel::Entity::find()
            .filter(notification_channel::Column::Id.is_in(channel_ids))
            .all(&state.db)
            .await?
            .into_iter()
            .map(|c| (c.id, c))
            .collect()
    };
    Ok(IncidentDetail {
        incident: item(i, name),
        deliveries: logs
            .into_iter()
            .map(|l| {
                let ch = l.channel_id.and_then(|c| channels.get(&c));
                DeliveryItem {
                    channel_name: ch.map(|c| c.name.clone()),
                    channel_kind: ch.map(|c| c.kind.clone()),
                    event: l.event,
                    success: l.success,
                    error: l.error,
                    sent_at: l.sent_at.with_timezone(&Utc),
                }
            })
            .collect(),
    })
}

#[vespera::route(get, path = "/{id}", tags = ["incidents"], error_status = [404])]
pub async fn get_one(
    State(state): State<AppState>,
    Path(id): Path<i32>,
) -> ApiResult<IncidentDetail> {
    Ok(Json(load(&state, id).await?))
}

#[derive(Debug, Deserialize, Schema, Validate)]
#[serde(rename_all = "camelCase")]
pub struct NoteInput {
    #[garde(length(chars, max = 5000))]
    pub note: Option<String>,
}

/// SCR-06-2 메모.
#[vespera::route(put, path = "/{id}/note", tags = ["incidents"], error_status = [404, 422])]
pub async fn note(
    State(state): State<AppState>,
    Path(id): Path<i32>,
    Validated(Json(input)): Validated<Json<NoteInput>>,
) -> ApiResult<IncidentDetail> {
    let i = incident::Entity::find_by_id(id)
        .one(&state.db)
        .await?
        .ok_or_else(|| ApiError::not_found("장애"))?;
    let mut am = i.into_active_model();
    am.note = Set(input
        .note
        .map(|n| n.trim().to_string())
        .filter(|n| !n.is_empty()));
    am.updated_at = Set(Some(Utc::now().fixed_offset()));
    am.update(&state.db).await?;
    Ok(Json(load(&state, id).await?))
}
