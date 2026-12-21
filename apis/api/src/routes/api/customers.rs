//! Customers group monitors, channels and status pages (SCR-03-5 고객 선택).

use std::collections::HashMap;

use chrono::Utc;
use garde::Validate;
use sea_orm::sea_query::{Expr, Func, SimpleExpr};
use sea_orm::{
    ActiveModelTrait, ColumnTrait, EntityTrait, PaginatorTrait, QueryFilter, QueryOrder,
    QuerySelect, Set,
};
use serde::{Deserialize, Serialize};
use vespera::Schema;
use vespera::Validated;
use vespera::axum::Json;
use vespera::axum::extract::State;

use crate::error::{ApiError, ApiResult};
use crate::models::{customer, monitor};
use crate::utils::AppState;

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct CustomerItem {
    pub id: i32,
    pub name: String,
    pub is_default: bool,
    pub monitor_count: i64,
}

#[derive(Debug, Deserialize, Schema, Validate)]
#[serde(rename_all = "camelCase")]
pub struct CustomerInput {
    #[garde(length(chars, min = 1, max = 100))]
    pub name: String,
}

#[vespera::route(get, tags = ["customers"])]
pub async fn list(State(state): State<AppState>) -> ApiResult<Vec<CustomerItem>> {
    let counts: HashMap<i32, i64> = monitor::Entity::find()
        .select_only()
        .column(monitor::Column::CustomerId)
        .column_as(
            SimpleExpr::from(Func::count(Expr::col(monitor::Column::Id))),
            "n",
        )
        .group_by(monitor::Column::CustomerId)
        .into_tuple::<(i32, i64)>()
        .all(&state.db)
        .await?
        .into_iter()
        .collect();
    let rows = customer::Entity::find()
        .order_by_desc(customer::Column::IsDefault)
        .order_by_asc(customer::Column::Name)
        .all(&state.db)
        .await?;
    Ok(Json(
        rows.into_iter()
            .map(|c| CustomerItem {
                monitor_count: counts.get(&c.id).copied().unwrap_or(0),
                id: c.id,
                name: c.name,
                is_default: c.is_default,
            })
            .collect(),
    ))
}

#[vespera::route(post, tags = ["customers"], error_status = [409, 422])]
pub async fn create(
    State(state): State<AppState>,
    Validated(Json(input)): Validated<Json<CustomerInput>>,
) -> ApiResult<CustomerItem> {
    let name = input.name.trim().to_string();
    let exists = customer::Entity::find()
        .filter(customer::Column::Name.eq(name.clone()))
        .count(&state.db)
        .await?;
    if exists > 0 {
        return Err(ApiError::conflict(
            "duplicate_name",
            "같은 이름의 고객이 이미 있습니다",
        ));
    }
    let c = customer::ActiveModel {
        name: Set(name),
        is_default: Set(false),
        created_at: Set(Utc::now().fixed_offset()),
        ..Default::default()
    }
    .insert(&state.db)
    .await?;
    Ok(Json(CustomerItem {
        id: c.id,
        name: c.name,
        is_default: c.is_default,
        monitor_count: 0,
    }))
}
