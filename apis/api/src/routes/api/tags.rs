//! 태그: made with the monitors that carry them, so there is only the list (/api/v1).

use std::collections::HashMap;

use sea_orm::{ColumnTrait, EntityTrait, QueryFilter, QueryOrder};
use serde::{Deserialize, Serialize};
use vespera::Schema;
use vespera::axum::Json;
use vespera::axum::extract::{Query, State};

use crate::error::ApiResult;
use crate::models::{monitor_tag, tag};
use crate::utils::AppState;

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct TagItem {
    pub id: i32,
    pub name: String,
    pub monitor_count: i64,
}

#[derive(Debug, Deserialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct TagsQuery {
    pub customer_id: i32,
}

#[vespera::route(get, tags = ["tags"])]
pub async fn list(
    State(state): State<AppState>,
    Query(q): Query<TagsQuery>,
) -> ApiResult<Vec<TagItem>> {
    let tags = tag::Entity::find()
        .filter(tag::Column::CustomerId.eq(q.customer_id))
        .order_by_asc(tag::Column::Name)
        .all(&state.db)
        .await?;
    let mut counts: HashMap<i32, i64> = HashMap::new();
    for link in monitor_tag::Entity::find()
        .filter(monitor_tag::Column::TagId.is_in(tags.iter().map(|t| t.id)))
        .all(&state.db)
        .await?
    {
        *counts.entry(link.tag_id).or_default() += 1;
    }
    Ok(Json(
        tags.into_iter()
            .map(|t| TagItem {
                monitor_count: counts.get(&t.id).copied().unwrap_or_default(),
                id: t.id,
                name: t.name,
            })
            .collect(),
    ))
}
