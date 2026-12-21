//! An existing notice (SCR-08-5): 진행 기록 더하기 and 수정, 제목·영향받는 서비스, 공지 삭제.

use chrono::Utc;
use garde::Validate;
use sea_orm::{
    ActiveModelTrait, ColumnTrait, EntityTrait, IntoActiveModel, QueryFilter, QueryOrder, Set,
    TransactionTrait,
};
use serde::Deserialize;
use vespera::Schema;
use vespera::Validated;
use vespera::axum::Json;
use vespera::axum::extract::{Path, State};

use crate::routes::api::monitors::Deleted;

use crate::error::{ApiError, ApiResult};
use crate::models::status_notice::{self, NoticeState};
use crate::models::status_notice_update;
use crate::routes::api::status_pages::{NoticeItem, notices_for, set_affected, to_update_state};
use crate::utils::AppState;

#[derive(Debug, Deserialize, Schema, Validate)]
#[serde(rename_all = "camelCase")]
pub struct NoticeUpdateInput {
    #[garde(skip)]
    pub state: NoticeState,
    #[garde(length(chars, min = 1, max = 2000))]
    pub body: String,
}

#[derive(Debug, Deserialize, Schema, Validate)]
#[serde(rename_all = "camelCase")]
pub struct NoticeEditInput {
    #[garde(length(chars, min = 1, max = 200))]
    pub title: String,
    /// 영향받는 서비스: monitor ids.
    #[garde(length(max = 200))]
    pub affected: Vec<i32>,
}

async fn item(state: &AppState, page_id: i32, id: i32) -> ApiResult<NoticeItem> {
    notices_for(&state.db, page_id, None)
        .await?
        .into_iter()
        .find(|x| x.id == id)
        .map(Json)
        .ok_or_else(|| ApiError::not_found("공지"))
}

/// The notice follows its newest 기록: its 단계, and 해결 closes it.
async fn follow_newest<C: sea_orm::ConnectionTrait>(
    db: &C,
    n: status_notice::Model,
) -> Result<(), ApiError> {
    let newest = status_notice_update::Entity::find()
        .filter(status_notice_update::Column::StatusNoticeId.eq(n.id))
        .order_by_desc(status_notice_update::Column::CreatedAt)
        .order_by_desc(status_notice_update::Column::Id)
        .one(db)
        .await?;
    let Some(newest) = newest else {
        return Ok(());
    };
    let state = from_update_state(&newest.state);
    let resolved = state == NoticeState::Resolved;
    let mut am = n.clone().into_active_model();
    am.resolved_at = Set(if resolved {
        n.resolved_at.or(Some(newest.created_at))
    } else {
        None
    });
    am.state = Set(state);
    am.updated_at = Set(Some(Utc::now().fixed_offset()));
    am.update(db).await?;
    Ok(())
}

fn from_update_state(s: &status_notice_update::NoticeUpdateState) -> NoticeState {
    use status_notice_update::NoticeUpdateState as U;
    match s {
        U::Investigating => NoticeState::Investigating,
        U::Identified => NoticeState::Identified,
        U::Monitoring => NoticeState::Monitoring,
        U::Resolved => NoticeState::Resolved,
    }
}

/// 08-5: 제목 and 영향받는 서비스 of a notice.
#[vespera::route(put, path = "/{id}", tags = ["status-pages"], error_status = [404, 422])]
pub async fn edit_notice(
    State(state): State<AppState>,
    Path(id): Path<i32>,
    Validated(Json(input)): Validated<Json<NoticeEditInput>>,
) -> ApiResult<NoticeItem> {
    let txn = state.db.begin().await?;
    let n = status_notice::Entity::find_by_id(id)
        .one(&txn)
        .await?
        .ok_or_else(|| ApiError::not_found("공지"))?;
    let page_id = n.status_page_id;
    let mut am = n.into_active_model();
    am.title = Set(input.title.trim().to_string());
    am.updated_at = Set(Some(Utc::now().fixed_offset()));
    am.update(&txn).await?;
    set_affected(&txn, id, &input.affected).await?;
    txn.commit().await?;
    item(&state, page_id, id).await
}

/// 08-5 [공지 삭제]: the notice and its 기록 leave the public page.
#[vespera::route(delete, path = "/{id}", tags = ["status-pages"], error_status = [404])]
pub async fn delete_notice(
    State(state): State<AppState>,
    Path(id): Path<i32>,
) -> ApiResult<Deleted> {
    let res = status_notice::Entity::delete_by_id(id)
        .exec(&state.db)
        .await?;
    if res.rows_affected == 0 {
        return Err(ApiError::not_found("공지"));
    }
    Ok(Json(Deleted { id }))
}

/// 08-5 기록 [수정]: its 단계 and 내용; the notice follows its newest 기록.
#[vespera::route(
    put,
    path = "/{id}/updates/{update_id}",
    tags = ["status-pages"],
    error_status = [404, 422]
)]
pub async fn edit_update(
    State(state): State<AppState>,
    Path((id, update_id)): Path<(i32, i32)>,
    Validated(Json(input)): Validated<Json<NoticeUpdateInput>>,
) -> ApiResult<NoticeItem> {
    let txn = state.db.begin().await?;
    let n = status_notice::Entity::find_by_id(id)
        .one(&txn)
        .await?
        .ok_or_else(|| ApiError::not_found("공지"))?;
    let u = status_notice_update::Entity::find_by_id(update_id)
        .one(&txn)
        .await?
        .filter(|u| u.status_notice_id == id)
        .ok_or_else(|| ApiError::not_found("기록"))?;
    let page_id = n.status_page_id;
    let mut am = u.into_active_model();
    am.state = Set(to_update_state(&input.state));
    am.body = Set(input.body.trim().to_string());
    am.update(&txn).await?;
    follow_newest(&txn, n).await?;
    txn.commit().await?;
    item(&state, page_id, id).await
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
