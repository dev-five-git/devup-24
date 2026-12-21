//! Recent events feed (SCR-03 최근 이벤트 10건).

use std::collections::HashMap;

use chrono::{DateTime, Utc};
use sea_orm::{ColumnTrait, EntityTrait, QueryFilter, QueryOrder, QuerySelect};
use serde::{Deserialize, Serialize};
use vespera::Schema;
use vespera::axum::Json;
use vespera::axum::extract::{Query, State};

use crate::error::ApiResult;
use crate::models::monitor;
use crate::models::monitor_event::{self, MonitorEventKind};
use crate::models::system_event::{self, SystemEventKind};
use crate::utils::AppState;

/// Shown in the 감시 대상 column for events of the monitoring server itself.
pub const SERVER_NAME: &str = "감시 서버";

#[derive(Debug, Deserialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct EventsQuery {
    pub customer_id: Option<i32>,
    /// 1 to 100, default 10.
    pub limit: Option<u64>,
}

/// What happened: a monitor's events and Devup24's own (감시 서버 연결 회복).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub enum EventKind {
    Down,
    Up,
    Paused,
    Resumed,
    CertExpiring,
    Heartbeat,
    ProbeOutage,
    ProbeRecovered,
}

impl From<MonitorEventKind> for EventKind {
    fn from(kind: MonitorEventKind) -> Self {
        match kind {
            MonitorEventKind::Down => Self::Down,
            MonitorEventKind::Up => Self::Up,
            MonitorEventKind::Paused => Self::Paused,
            MonitorEventKind::Resumed => Self::Resumed,
            MonitorEventKind::CertExpiring => Self::CertExpiring,
            MonitorEventKind::Heartbeat => Self::Heartbeat,
        }
    }
}

impl From<SystemEventKind> for EventKind {
    fn from(kind: SystemEventKind) -> Self {
        match kind {
            SystemEventKind::ProbeOutage => Self::ProbeOutage,
            SystemEventKind::ProbeRecovered => Self::ProbeRecovered,
        }
    }
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct EventItem {
    pub id: i64,
    /// null for events of the monitoring server itself (감시 서버 연결 회복).
    pub monitor_id: Option<i32>,
    /// The monitor's name, or "감시 서버" for events of the monitoring server itself.
    pub monitor_name: String,
    pub kind: EventKind,
    pub message: Option<String>,
    pub occurred_at: DateTime<Utc>,
}

#[vespera::route(get, tags = ["events"])]
pub async fn list(
    State(state): State<AppState>,
    Query(q): Query<EventsQuery>,
) -> ApiResult<Vec<EventItem>> {
    let limit = q.limit.unwrap_or(10).clamp(1, 100);
    let mut query = monitor_event::Entity::find();
    let mut system = system_event::Entity::find();
    if let Some(c) = q.customer_id {
        query = query.filter(monitor_event::Column::CustomerId.eq(c));
        system = system.filter(system_event::Column::CustomerId.eq(c));
    }
    let rows = query
        .order_by_desc(monitor_event::Column::OccurredAt)
        .order_by_desc(monitor_event::Column::Id)
        .limit(limit)
        .all(&state.db)
        .await?;
    let system = system
        .order_by_desc(system_event::Column::OccurredAt)
        .order_by_desc(system_event::Column::Id)
        .limit(limit)
        .all(&state.db)
        .await?;
    let ids: Vec<i32> = rows.iter().map(|e| e.monitor_id).collect();
    let names: HashMap<i32, String> = if ids.is_empty() {
        HashMap::new()
    } else {
        monitor::Entity::find()
            .filter(monitor::Column::Id.is_in(ids))
            .all(&state.db)
            .await?
            .into_iter()
            .map(|m| (m.id, m.name))
            .collect()
    };
    let mut items: Vec<EventItem> = rows
        .into_iter()
        .map(|e| EventItem {
            monitor_name: names.get(&e.monitor_id).cloned().unwrap_or_default(),
            id: e.id,
            monitor_id: Some(e.monitor_id),
            kind: e.kind.into(),
            message: e.message,
            occurred_at: e.occurred_at.with_timezone(&Utc),
        })
        .chain(system.into_iter().map(|e| EventItem {
            monitor_name: SERVER_NAME.to_string(),
            id: e.id,
            monitor_id: None,
            kind: e.kind.into(),
            message: e.message,
            occurred_at: e.occurred_at.with_timezone(&Utc),
        }))
        .collect();
    items.sort_by_key(|e| std::cmp::Reverse(e.occurred_at));
    items.truncate(usize::try_from(limit).unwrap_or(usize::MAX));
    Ok(Json(items))
}
