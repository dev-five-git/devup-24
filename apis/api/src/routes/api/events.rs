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
use crate::utils::AppState;

#[derive(Debug, Deserialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct EventsQuery {
    pub customer_id: Option<i32>,
    /// 1 to 100, default 10.
    pub limit: Option<u64>,
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct EventItem {
    pub id: i64,
    pub monitor_id: i32,
    pub monitor_name: String,
    pub kind: MonitorEventKind,
    pub message: Option<String>,
    pub occurred_at: DateTime<Utc>,
}

#[vespera::route(get, tags = ["events"])]
pub async fn list(
    State(state): State<AppState>,
    Query(q): Query<EventsQuery>,
) -> ApiResult<Vec<EventItem>> {
    let mut query = monitor_event::Entity::find();
    if let Some(c) = q.customer_id {
        query = query.filter(monitor_event::Column::CustomerId.eq(c));
    }
    let rows = query
        .order_by_desc(monitor_event::Column::OccurredAt)
        .order_by_desc(monitor_event::Column::Id)
        .limit(q.limit.unwrap_or(10).clamp(1, 100))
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
    Ok(Json(
        rows.into_iter()
            .map(|e| EventItem {
                monitor_name: names.get(&e.monitor_id).cloned().unwrap_or_default(),
                id: e.id,
                monitor_id: e.monitor_id,
                kind: e.kind,
                message: e.message,
                occurred_at: e.occurred_at.with_timezone(&Utc),
            })
            .collect(),
    ))
}
