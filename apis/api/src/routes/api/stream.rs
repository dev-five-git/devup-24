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
    // A word at once. The web server passes the answer on with its first byte, which was a check or
    // the keep-alive 15 seconds later: until then a browser was still connecting, and pages left
    // meanwhile held on to its six connections.
    let hello = tokio_stream::once(Ok(Event::default().comment("open")));
    Sse::new(hello.chain(stream)).keep_alive(KeepAlive::default())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::services::summaries::testing;
    use std::time::Duration;
    use vespera::axum::response::IntoResponse;

    #[tokio::test]
    async fn the_stream_says_something_at_once() {
        let state = testing::state().await;
        let answer = events(State(state), Query(StreamQuery { customer_id: None }))
            .await
            .into_response();
        let mut body = answer.into_body().into_data_stream();
        // The keep-alive comes after 15 seconds.
        let first = tokio::time::timeout(Duration::from_secs(1), body.next()).await;
        assert_eq!(&first.unwrap().unwrap().unwrap()[..], b": open\n\n");
    }
}
