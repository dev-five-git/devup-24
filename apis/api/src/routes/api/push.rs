//! Batch-job heartbeat push (SCR-05-4). Public: the token itself is the credential.

use sea_orm::{ColumnTrait, EntityTrait, QueryFilter};
use serde::Serialize;
use vespera::Schema;
use vespera::axum::Json;
use vespera::axum::extract::{Path, State};

use crate::error::{ApiError, ApiResult};
use crate::models::monitor::{self, MonitorKind, MonitorStatus};
use crate::utils::AppState;

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct PushAck {
    pub ok: bool,
    pub paused: bool,
}

async fn receive(state: &AppState, token: &str) -> ApiResult<PushAck> {
    if token.len() != 64 {
        return Err(ApiError::not_found("감시 대상"));
    }
    let m = monitor::Entity::find()
        .filter(monitor::Column::HeartbeatToken.eq(token))
        .filter(monitor::Column::Kind.eq(MonitorKind::Heartbeat))
        .one(&state.db)
        .await?
        .ok_or_else(|| ApiError::not_found("감시 대상"))?;
    if m.status == MonitorStatus::Paused {
        return Ok(Json(PushAck {
            ok: true,
            paused: true,
        }));
    }
    state.engine.heartbeat(&m).await?;
    Ok(Json(PushAck {
        ok: true,
        paused: false,
    }))
}

#[vespera::route(get, path = "/{token}", tags = ["push"], error_status = [404])]
pub async fn push_get(
    State(state): State<AppState>,
    Path(token): Path<String>,
) -> ApiResult<PushAck> {
    receive(&state, &token).await
}

#[vespera::route(post, path = "/{token}", tags = ["push"], error_status = [404])]
pub async fn push_post(
    State(state): State<AppState>,
    Path(token): Path<String>,
) -> ApiResult<PushAck> {
    receive(&state, &token).await
}
