//! Batch-job heartbeat push (SCR-05-4). Public: the token itself is the credential.

use chrono::Utc;
use sea_orm::{ColumnTrait, EntityTrait, QueryFilter};
use serde::{Deserialize, Serialize};
use vespera::Schema;
use vespera::axum::Json;
use vespera::axum::extract::{Path, Query, State};

use crate::engine::Signal;
use crate::error::{ApiError, ApiResult};
use crate::models::monitor::{self, MonitorKind, MonitorStatus};
use crate::utils::AppState;

/// Longest msg kept from a push.
const NOTE_CHARS: usize = 200;

/// What a batch job may send along (SCR-04-3 명령 예시: ?status=up&msg=백업 완료&ping=720).
#[derive(Debug, Default, Deserialize, Schema)]
pub struct PushQuery {
    /// up (default) or down: down records an outage at once.
    pub status: Option<String>,
    /// Shown in 받은 신호 메시지; cut to 200 characters.
    pub msg: Option<String>,
    /// Seconds the job ran (소요 시간).
    pub ping: Option<String>,
}

impl PushQuery {
    fn signal(self) -> Signal {
        let note = self
            .msg
            .map(|m| m.trim().chars().take(NOTE_CHARS).collect::<String>())
            .filter(|m| !m.is_empty());
        // Whole seconds; a fraction is dropped.
        let duration_seconds = self
            .ping
            .and_then(|p| p.trim().split('.').next().map(str::to_string))
            .and_then(|whole| whole.parse::<u64>().ok())
            .map(|s| i32::try_from(s).unwrap_or(i32::MAX));
        Signal {
            ok: !matches!(self.status.as_deref(), Some("down")),
            note,
            duration_seconds,
        }
    }
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct PushAck {
    pub ok: bool,
    pub paused: bool,
}

async fn receive(state: &AppState, token: &str, query: PushQuery) -> ApiResult<PushAck> {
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
    // A job calling more than once within a second is recorded once (04-3 와이어 1:8876).
    let last = crate::services::last_push_at(&state.db, m.id).await?;
    if last.is_some_and(|at| Utc::now() - at < chrono::Duration::seconds(1)) {
        return Ok(Json(PushAck {
            ok: true,
            paused: false,
        }));
    }
    state.engine.heartbeat(&m, query.signal()).await?;
    Ok(Json(PushAck {
        ok: true,
        paused: false,
    }))
}

#[vespera::route(get, path = "/{token}", tags = ["push"], error_status = [404])]
pub async fn push_get(
    State(state): State<AppState>,
    Path(token): Path<String>,
    Query(query): Query<PushQuery>,
) -> ApiResult<PushAck> {
    receive(&state, &token, query).await
}

#[vespera::route(post, path = "/{token}", tags = ["push"], error_status = [404])]
pub async fn push_post(
    State(state): State<AppState>,
    Path(token): Path<String>,
    Query(query): Query<PushQuery>,
) -> ApiResult<PushAck> {
    receive(&state, &token, query).await
}

#[cfg(test)]
mod tests {
    use super::PushQuery;

    fn query(status: Option<&str>, msg: Option<&str>, ping: Option<&str>) -> PushQuery {
        PushQuery {
            status: status.map(str::to_string),
            msg: msg.map(str::to_string),
            ping: ping.map(str::to_string),
        }
    }

    #[test]
    fn reads_status_msg_and_ping() {
        let s = query(None, Some(" 백업 완료 "), Some("720")).signal();
        assert!(s.ok);
        assert_eq!(s.note.as_deref(), Some("백업 완료"));
        assert_eq!(s.duration_seconds, Some(720));
        let down = query(Some("down"), Some(""), Some("12.6")).signal();
        assert!(!down.ok);
        assert_eq!(down.note, None);
        assert_eq!(down.duration_seconds, Some(12));
    }

    #[test]
    fn ignores_bad_ping_and_cuts_long_messages() {
        let s = query(Some("up"), Some(&"가".repeat(300)), Some("-1")).signal();
        assert!(s.ok);
        assert_eq!(s.note.map(|n| n.chars().count()), Some(200));
        assert_eq!(s.duration_seconds, None);
        assert_eq!(
            query(None, None, Some("abc")).signal().duration_seconds,
            None
        );
        assert_eq!(
            query(None, None, Some("99999999999"))
                .signal()
                .duration_seconds,
            Some(i32::MAX)
        );
    }
}
