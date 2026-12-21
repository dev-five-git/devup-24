//! Progress entries on an existing notice (SCR-08-5 진행 기록 더하기).

use chrono::Utc;
use garde::Validate;
use sea_orm::{ActiveModelTrait, EntityTrait, IntoActiveModel, Set, TransactionTrait};
use serde::Deserialize;
use vespera::Schema;
use vespera::Validated;
use vespera::axum::Json;
use vespera::axum::extract::{Path, State};

use crate::error::{ApiError, ApiResult};
use crate::models::status_notice::{self, NoticeState};
use crate::models::status_notice_update;
use crate::routes::api::status_pages::{NoticeItem, notices_for, to_update_state};
use crate::utils::AppState;

#[derive(Debug, Deserialize, Schema, Validate)]
#[serde(rename_all = "camelCase")]
pub struct NoticeUpdateInput {
    #[garde(skip)]
    pub state: NoticeState,
    #[garde(length(chars, min = 1, max = 5000))]
    pub body: String,
}

#[vespera::route(post, path = "/{id}/updates", tags = ["status-pages"], error_status = [404, 422])]
pub async fn add_update(
    State(state): State<AppState>,
    Path(id): Path<i32>,
    Validated(Json(input)): Validated<Json<NoticeUpdateInput>>,
) -> ApiResult<NoticeItem> {
    let txn = state.db.begin().await?;
    let n = status_notice::Entity::find_by_id(id)
        .one(&txn)
        .await?
        .ok_or_else(|| ApiError::not_found("공지"))?;
    let page_id = n.status_page_id;
    let now = Utc::now().fixed_offset();
    status_notice_update::ActiveModel {
        status_notice_id: Set(id),
        state: Set(to_update_state(&input.state)),
        body: Set(input.body.trim().to_string()),
        created_at: Set(now),
        ..Default::default()
    }
    .insert(&txn)
    .await?;
    let mut am = n.into_active_model();
    am.resolved_at = Set((input.state == NoticeState::Resolved).then_some(now));
    am.state = Set(input.state);
    am.updated_at = Set(Some(now));
    am.update(&txn).await?;
    txn.commit().await?;
    notices_for(&state.db, page_id, None)
        .await?
        .into_iter()
        .find(|x| x.id == id)
        .map(Json)
        .ok_or_else(|| ApiError::not_found("공지"))
}
