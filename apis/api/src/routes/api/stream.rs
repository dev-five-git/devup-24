//! Live updates for the dashboard (SCR-03 화면 설명 12: 5초 안에 반영).

use std::convert::Infallible;

use serde::Deserialize;
use tokio_stream::wrappers::BroadcastStream;
use tokio_stream::{Stream, StreamExt};
use vespera::Schema;
use vespera::axum::extract::{Query, State};
use vespera::axum::response::sse::{Event, KeepAlive, Sse};

use crate::utils::AppState;

#[derive(Debug, Deserialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct StreamQuery {
    pub customer_id: Option<i32>,
}

/// Server-sent events named "check" carrying EngineEvent JSON.
#[vespera::route(get, tags = ["monitors"])]
pub async fn events(
    State(state): State<AppState>,
    Query(q): Query<StreamQuery>,
) -> Sse<impl Stream<Item = Result<Event, Infallible>>> {
    let customer = q.customer_id;
    let stream = BroadcastStream::new(state.engine.subscribe()).filter_map(move |msg| {
        let ev = msg.ok()?;
        if customer.is_some_and(|c| c != ev.customer_id) {
            return None;
        }
        Event::default().event("check").json_data(&ev).ok().map(Ok)
    });
    Sse::new(stream).keep_alive(KeepAlive::default())
}
