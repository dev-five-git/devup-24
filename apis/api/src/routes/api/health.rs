//! Answers at the 외부 접속 주소 for [연결 확인] (FR-077). No session: it is asked from outside.

use serde::{Deserialize, Serialize};
use vespera::Schema;
use vespera::axum::Json;
use vespera::axum::extract::State;

use crate::error::ApiResult;
use crate::services::settings;
use crate::utils::AppState;

#[derive(Debug, Clone, Serialize, Deserialize, Schema, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Health {
    /// Always "ok".
    pub status: String,
    /// 설치 번호, made up at the first start.
    pub install_id: String,
}

#[vespera::route(get, tags = ["public"])]
pub async fn health(State(state): State<AppState>) -> ApiResult<Health> {
    Ok(Json(Health {
        status: "ok".to_string(),
        install_id: settings::install_id(&state.db).await?,
    }))
}
