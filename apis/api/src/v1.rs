//! 공식 API (FR-039): /api/v1, opened by an API 키 and by nothing else.
//!
//! What a key may do is the table below, and only that. Each line leads to the route the screens use,
//! so the checks of the values and of the customer are the same ones; this adds whose key it is, what
//! its role allows, 120 requests a minute, pages of 100 and 요청 고유값. A change to a route here
//! changes what other people's programs get: names and meanings stay as they are within v1.

use std::time::Instant;

use chrono::Utc;
use sea_orm::{DatabaseConnection, DbErr, EntityTrait};
use serde_json::{Value, json};
use vespera::axum::body::{Body, to_bytes};
use vespera::axum::extract::{Request, State};
use vespera::axum::http::{HeaderMap, HeaderValue, Method, StatusCode, Uri, header};
use vespera::axum::middleware::Next;
use vespera::axum::response::{IntoResponse, Response};

use crate::auth::{CurrentAdmin, sha256_hex};
use crate::error::ApiError;
use crate::models::api_key::{self, ApiKeyRole};
use crate::models::api_key_event::ApiKeyEventKind;
use crate::models::{
    customer, incident, maintenance, maintenance_turn, monitor, notification_channel,
    status_notice, status_page,
};
use crate::services::api_requests::{self, Before};
use crate::services::{api_keys, login_log};
use crate::utils::AppState;

pub const ROOT: &str = "/api/v1";
/// 목록 조회는 한 번에 최대 100건 (FR-039).
const MOST: usize = 100;
/// A logo is 1MB, and no request here carries one.
const BODY_LIMIT: usize = 1024 * 1024;
const ANSWER_LIMIT: usize = 32 * 1024 * 1024;
pub const REQUEST_KEY: &str = "idempotency-key";
const REPLAYED: &str = "idempotent-replayed";

/// Whose the {id} of an address is.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Of {
    /// No id in the address: the customer of the key is put into the query or the body.
    Key,
    Monitor,
    Incident,
    Channel,
    Page,
    Notice,
    Maintenance,
    Turn,
}

/// What becomes of the answer.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Shape {
    As,
    /// An array, newest first, in pages.
    List,
    /// One array of an object of them, by ?state=.
    ListOf(&'static [&'static str]),
    /// It pages by itself (확인 기록).
    Paged,
    /// The customers: only the key's own.
    Own,
    /// A monitor without its 신호 주소, which is told only when it is made.
    Quiet,
}

struct Op {
    method: Method,
    path: &'static str,
    to: &'static str,
    /// As the 보안 기록 says it.
    what: &'static str,
    of: Of,
    shape: Shape,
}

const fn op(
    method: Method,
    path: &'static str,
    to: &'static str,
    what: &'static str,
    of: Of,
    shape: Shape,
) -> Op {
    Op {
        method,
        path,
        to,
        what,
        of,
        shape,
    }
}

const TURNS: &[&str] = &["upcoming", "running", "ended"];

/// Customers, API 키, settings, 비공개 and 자체 도메인 are changed by no key (명세 31:43252).
#[rustfmt::skip]
static OPS: [Op; 36] = [
    op(Method::GET, "/customers", "/api/customers", "고객 보기", Of::Key, Shape::Own),
    op(Method::GET, "/tags", "/api/tags", "태그 보기", Of::Key, Shape::List),

    op(Method::GET, "/monitors", "/api/monitors", "감시 대상 보기", Of::Key, Shape::List),
    op(Method::POST, "/monitors", "/api/monitors", "감시 대상 만들기", Of::Key, Shape::As),
    op(Method::GET, "/monitors/{id}", "/api/monitors/{id}", "감시 대상 보기", Of::Monitor, Shape::Quiet),
    op(Method::PUT, "/monitors/{id}", "/api/monitors/{id}", "감시 대상 고치기", Of::Monitor, Shape::Quiet),
    op(Method::DELETE, "/monitors/{id}", "/api/monitors/{id}", "감시 대상 지우기", Of::Monitor, Shape::As),
    op(Method::POST, "/monitors/{id}/pause", "/api/monitors/{id}/pause", "감시 일시 정지", Of::Monitor, Shape::As),
    op(Method::POST, "/monitors/{id}/resume", "/api/monitors/{id}/resume", "감시 다시 시작", Of::Monitor, Shape::Quiet),
    op(Method::GET, "/monitors/{id}/checks", "/api/monitors/{id}/history", "확인 기록 보기", Of::Monitor, Shape::Paged),

    op(Method::GET, "/incidents", "/api/incidents", "장애 보기", Of::Key, Shape::List),
    op(Method::GET, "/incidents/{id}", "/api/incidents/{id}", "장애 보기", Of::Incident, Shape::As),
    op(Method::PUT, "/incidents/{id}/note", "/api/incidents/{id}/note", "장애 메모 쓰기", Of::Incident, Shape::As),

    op(Method::GET, "/channels", "/api/channels", "알림 채널 보기", Of::Key, Shape::List),
    op(Method::POST, "/channels", "/api/channels", "알림 채널 만들기", Of::Key, Shape::As),
    op(Method::PUT, "/channels/{id}", "/api/channels/{id}", "알림 채널 고치기", Of::Channel, Shape::As),
    op(Method::DELETE, "/channels/{id}", "/api/channels/{id}", "알림 채널 지우기", Of::Channel, Shape::As),
    op(Method::POST, "/channels/{id}/test", "/api/channels/{id}/test", "알림 시험 보내기", Of::Channel, Shape::As),

    op(Method::GET, "/status-pages", "/api/status-pages", "상태 페이지 보기", Of::Key, Shape::List),
    op(Method::POST, "/status-pages", "/api/status-pages", "상태 페이지 만들기", Of::Key, Shape::As),
    op(Method::GET, "/status-pages/{id}", "/api/status-pages/{id}", "상태 페이지 보기", Of::Page, Shape::As),
    op(Method::PUT, "/status-pages/{id}", "/api/status-pages/{id}", "상태 페이지 고치기", Of::Page, Shape::As),
    op(Method::DELETE, "/status-pages/{id}", "/api/status-pages/{id}", "상태 페이지 지우기", Of::Page, Shape::As),
    op(Method::GET, "/status-pages/{id}/notices", "/api/status-pages/{id}/notices", "장애 공지 보기", Of::Page, Shape::List),
    op(Method::POST, "/status-pages/{id}/notices", "/api/status-pages/{id}/notices", "장애 공지 올리기", Of::Page, Shape::As),
    op(Method::PUT, "/notices/{id}", "/api/notices/{id}", "장애 공지 고치기", Of::Notice, Shape::As),
    op(Method::DELETE, "/notices/{id}", "/api/notices/{id}", "장애 공지 지우기", Of::Notice, Shape::As),
    op(Method::POST, "/notices/{id}/updates", "/api/notices/{id}/updates", "장애 공지에 진행 상황 올리기", Of::Notice, Shape::As),
    op(Method::PUT, "/notices/{id}/updates/{n}", "/api/notices/{id}/updates/{n}", "장애 공지 고치기", Of::Notice, Shape::As),

    op(Method::GET, "/maintenances", "/api/maintenances", "점검 일정 보기", Of::Key, Shape::ListOf(TURNS)),
    op(Method::POST, "/maintenances", "/api/maintenances", "점검 일정 만들기", Of::Key, Shape::As),
    op(Method::GET, "/maintenances/{id}", "/api/maintenances/{id}", "점검 일정 보기", Of::Maintenance, Shape::As),
    op(Method::PUT, "/maintenances/{id}", "/api/maintenances/{id}", "점검 일정 고치기", Of::Maintenance, Shape::As),
    op(Method::DELETE, "/maintenances/{id}", "/api/maintenances/{id}", "점검 취소", Of::Maintenance, Shape::As),
    op(Method::POST, "/maintenances/turns/{id}/extend", "/api/maintenances/turns/{id}/extend", "점검 30분 늘리기", Of::Turn, Shape::As),
    op(Method::POST, "/maintenances/turns/{id}/end", "/api/maintenances/turns/{id}/end", "점검 지금 끝내기", Of::Turn, Shape::As),
];

/// The ids of an address, when the pattern is its.
fn ids(pattern: &str, path: &str) -> Option<Vec<i32>> {
    let (mut wanted, mut given) = (pattern.split('/'), path.split('/'));
    let mut found = Vec::new();
    loop {
        match (wanted.next(), given.next()) {
            (None, None) => return Some(found),
            (Some(w), Some(g)) if w.starts_with('{') => found.push(g.parse().ok()?),
            (Some(w), Some(g)) if w == g => {}
            _ => return None,
        }
    }
}

fn op_of(method: &Method, path: &str) -> Result<(&'static Op, Vec<i32>), ApiError> {
    let mut here = false;
    for op in &OPS {
        if let Some(ids) = ids(op.path, path) {
            if op.method == *method {
                return Ok((op, ids));
            }
            here = true;
        }
    }
    Err(if here {
        ApiError::new(
            StatusCode::METHOD_NOT_ALLOWED,
            "method_not_allowed",
            "이 주소로는 할 수 없는 요청입니다",
        )
    } else {
        ApiError::new(StatusCode::NOT_FOUND, "not_found", "없는 주소입니다")
    })
}

fn led_to(op: &Op, ids: &[i32]) -> String {
    let mut left = ids.iter();
    op.to
        .split('/')
        .map(|part| match part.starts_with('{') {
            true => left.next().map(i32::to_string).unwrap_or_default(),
            false => part.to_string(),
        })
        .collect::<Vec<_>>()
        .join("/")
}

/// None: there is no such thing.
async fn customer_of(db: &DatabaseConnection, of: Of, id: i32) -> Result<Option<i32>, DbErr> {
    let of_monitor = async |id: i32| {
        Ok::<_, DbErr>(
            monitor::Entity::find_by_id(id)
                .one(db)
                .await?
                .map(|m| m.customer_id),
        )
    };
    let of_page = async |id: i32| {
        Ok::<_, DbErr>(
            status_page::Entity::find_by_id(id)
                .one(db)
                .await?
                .map(|p| p.customer_id),
        )
    };
    let of_maintenance = async |id: i32| {
        Ok::<_, DbErr>(
            maintenance::Entity::find_by_id(id)
                .one(db)
                .await?
                .map(|m| m.customer_id),
        )
    };
    match of {
        Of::Key => Ok(None),
        Of::Monitor => of_monitor(id).await,
        Of::Page => of_page(id).await,
        Of::Maintenance => of_maintenance(id).await,
        Of::Channel => Ok(notification_channel::Entity::find_by_id(id)
            .one(db)
            .await?
            .map(|c| c.customer_id)),
        Of::Incident => match incident::Entity::find_by_id(id).one(db).await? {
            Some(i) => of_monitor(i.monitor_id).await,
            None => Ok(None),
        },
        Of::Notice => match status_notice::Entity::find_by_id(id).one(db).await? {
            Some(n) => of_page(n.status_page_id).await,
            None => Ok(None),
        },
        Of::Turn => match maintenance_turn::Entity::find_by_id(id).one(db).await? {
            Some(t) => of_maintenance(t.maintenance_id).await,
            None => Ok(None),
        },
    }
}

fn unauthorized(message: &str) -> ApiError {
    ApiError::new(StatusCode::UNAUTHORIZED, "unauthorized", message)
}

fn forbidden(message: &str) -> ApiError {
    ApiError::new(StatusCode::FORBIDDEN, "forbidden", message)
}

fn bearer(headers: &HeaderMap) -> Option<&str> {
    let (scheme, key) = headers
        .get(header::AUTHORIZATION)?
        .to_str()
        .ok()?
        .split_once(' ')?;
    scheme.eq_ignore_ascii_case("bearer").then(|| key.trim())
}

/// 권한 없음 in the 보안 기록, once an hour for the same key and doing.
async fn refused(
    state: &AppState,
    headers: &HeaderMap,
    key: &api_key::Model,
    what: &str,
    message: &str,
) -> ApiError {
    if state.api_keys.tells(key.id, what, Instant::now()) {
        let told = async {
            let whose = customer::Entity::find_by_id(key.customer_id)
                .one(&state.db)
                .await?
                .map(|c| c.name)
                .unwrap_or_default();
            login_log::record_key(
                &state.db,
                ApiKeyEventKind::Refused,
                login_log::address(headers),
                format!("{} · {whose} · {what}", key.name),
            )
            .await
        };
        if let Err(e) = told.await {
            say_err!("[API] 권한 없음을 기록하지 못했습니다: {e}");
        }
    }
    forbidden(message)
}

/// The query for the route behind, with the customer of the key; and what this pages by.
struct Asked {
    query: String,
    limit: usize,
    cursor: Option<i64>,
    state: Option<String>,
}

fn asked(uri: &Uri, op: &Op, customer_id: i32) -> Result<Asked, ApiError> {
    let given = reqwest::Url::parse(&format!("http://v1/?{}", uri.query().unwrap_or_default()))
        .map_err(|_| ApiError::invalid("주소의 조건을 읽지 못했습니다"))?;
    let mut out = reqwest::Url::parse("http://v1/").expect("a fixed address");
    let mut asked = Asked {
        query: String::new(),
        limit: MOST,
        cursor: None,
        state: None,
    };
    let pages = !matches!(op.shape, Shape::As | Shape::Quiet);
    {
        let mut pairs = out.query_pairs_mut();
        for (name, value) in given.query_pairs() {
            match name.as_ref() {
                "limit" if pages => {
                    asked.limit = value
                        .parse()
                        .ok()
                        .filter(|n| (1..=MOST).contains(n))
                        .ok_or_else(|| ApiError::invalid("limit은 1에서 100까지입니다"))?;
                }
                "cursor" if pages => {
                    asked.cursor = Some(value.parse().map_err(|_| {
                        ApiError::invalid("cursor에는 앞 답의 next를 그대로 넣어 주세요")
                    })?);
                }
                "state" if matches!(op.shape, Shape::ListOf(_)) => {
                    asked.state = Some(value.into_owned());
                }
                "customerId" => {
                    if value != customer_id.to_string() {
                        return Err(forbidden("이 키로는 다른 고객의 자료를 볼 수 없습니다"));
                    }
                }
                _ => {
                    pairs.append_pair(&name, &value);
                }
            }
        }
        if op.of == Of::Key {
            pairs.append_pair("customerId", &customer_id.to_string());
        }
        if op.shape == Shape::Paged {
            pairs.append_pair("pageSize", &asked.limit.to_string());
            if let Some(before) = asked.cursor {
                pairs.append_pair("before", &before.to_string());
            }
        }
    }
    asked.query = out.query().unwrap_or_default().to_string();
    Ok(asked)
}

/// The body with the customer of the key in it: it may be left out, and no other can be named.
fn body_for(op: &Op, sent: &[u8], customer_id: i32) -> Result<Vec<u8>, ApiError> {
    if sent.iter().all(u8::is_ascii_whitespace) {
        return Ok(Vec::new());
    }
    let mut body: Value = serde_json::from_slice(sent)
        .map_err(|_| ApiError::invalid("요청 내용이 JSON이 아닙니다"))?;
    // The inputs that name a customer: what is made or changed as a whole.
    let names_one = matches!(
        op.path,
        "/monitors"
            | "/monitors/{id}"
            | "/channels"
            | "/channels/{id}"
            | "/status-pages"
            | "/status-pages/{id}"
            | "/maintenances"
            | "/maintenances/{id}"
    );
    if names_one && let Some(fields) = body.as_object_mut() {
        match fields.get("customerId") {
            None | Some(Value::Null) => {
                fields.insert("customerId".to_string(), json!(customer_id));
            }
            Some(id) if *id == json!(customer_id) => {}
            Some(_) => return Err(forbidden("이 키로는 다른 고객의 자료를 바꿀 수 없습니다")),
        }
    }
    Ok(body.to_string().into_bytes())
}

/// { items, next }: next is the cursor of the page after it, null on the last one.
fn page(mut items: Vec<Value>, limit: usize, cursor: Option<i64>) -> Value {
    let id = |v: &Value| v.get("id").and_then(Value::as_i64).unwrap_or_default();
    items.sort_by_key(|v| std::cmp::Reverse(id(v)));
    if let Some(before) = cursor {
        items.retain(|v| id(v) < before);
    }
    let more = items.len() > limit;
    items.truncate(limit);
    let next = more
        .then(|| items.last().map(|v| id(v).to_string()))
        .flatten();
    json!({ "items": items, "next": next })
}

fn shaped(op: &Op, asked: &Asked, customer_id: i32, answer: Value) -> Result<Value, ApiError> {
    let list = |v: Value| match v {
        Value::Array(items) => items,
        _ => Vec::new(),
    };
    Ok(match (op.shape, answer) {
        (Shape::As, v) => v,
        (Shape::List, v) => page(list(v), asked.limit, asked.cursor),
        (Shape::Own, v) => {
            let own = list(v)
                .into_iter()
                .filter(|c| c.get("id") == Some(&json!(customer_id)))
                .collect();
            page(own, asked.limit, asked.cursor)
        }
        (Shape::ListOf(names), mut v) => {
            let wanted = asked.state.as_deref().unwrap_or(names[0]);
            if !names.contains(&wanted) {
                return Err(ApiError::invalid(format!(
                    "state에는 {} 가운데 하나를 넣어 주세요",
                    names.join(", ")
                )));
            }
            page(list(v[wanted].take()), asked.limit, asked.cursor)
        }
        (Shape::Paged, mut v) => {
            let items = list(v["items"].take());
            let next = (items.len() == asked.limit)
                .then(|| items.last().and_then(|i| i["id"].as_i64()))
                .flatten()
                .map(|id| id.to_string());
            json!({ "items": items, "next": next })
        }
        (Shape::Quiet, mut v) => {
            if let Some(fields) = v.as_object_mut() {
                fields.remove("heartbeatPath");
            }
            v
        }
    })
}

fn told(status: StatusCode, body: String) -> Response {
    let json = HeaderValue::from_static("application/json");
    (status, [(header::CONTENT_TYPE, json)], body).into_response()
}

/// Layered around the whole router, so that the address can still be changed: /api/v1 for a key,
/// everything else as it came.
pub async fn gate(State(state): State<AppState>, req: Request, next: Next) -> Response {
    let path = req.uri().path();
    let Some(rest) = path
        .strip_prefix(ROOT)
        .filter(|r| r.is_empty() || r.starts_with('/'))
    else {
        return next.run(req).await;
    };
    let rest = rest.to_string();
    answer(&state, &rest, req, next)
        .await
        .unwrap_or_else(IntoResponse::into_response)
}

async fn answer(
    state: &AppState,
    rest: &str,
    req: Request,
    next: Next,
) -> Result<Response, ApiError> {
    let now = Utc::now();
    let (mut parts, body) = req.into_parts();
    // A session of the screens opens nothing here (유진 12/22).
    let key = bearer(&parts.headers)
        .ok_or_else(|| unauthorized("Authorization 머리글에 'Bearer API키'를 넣어 주세요"))?;
    let key = api_keys::by_key(&state.db, key)
        .await?
        .ok_or_else(|| unauthorized("없는 API 키입니다"))?;
    match api_keys::state(&key, now) {
        api_keys::KeyState::On => {}
        api_keys::KeyState::Off => return Err(unauthorized("꺼진 API 키입니다")),
        api_keys::KeyState::Expired => return Err(unauthorized("만료된 API 키입니다")),
    }
    if let Some(seconds) = state.api_keys.over_limit(key.id, Instant::now()) {
        let told = ApiError::new(
            StatusCode::TOO_MANY_REQUESTS,
            "too_many_requests",
            format!(
                "한 키로는 1분에 {}번까지 요청할 수 있습니다",
                api_keys::A_MINUTE
            ),
        )
        .with_retry_after(seconds);
        let mut response = told.into_response();
        response
            .headers_mut()
            .insert(header::RETRY_AFTER, HeaderValue::from(seconds.max(1)));
        return Ok(response);
    }
    api_keys::used(&state.db, &key, now).await?;

    let (op, ids) = op_of(&parts.method, rest)?;
    if key.role == ApiKeyRole::Read && op.method != Method::GET {
        let message = "권한이 없습니다. 읽기 전용 키로는 바꿀 수 없습니다";
        return Err(refused(state, &parts.headers, &key, op.what, message).await);
    }
    if let Some(id) = ids.first() {
        match customer_of(&state.db, op.of, *id).await? {
            Some(owner) if owner == key.customer_id => {}
            Some(_) => {
                let message = "권한이 없습니다. 다른 고객의 것입니다";
                return Err(refused(state, &parts.headers, &key, op.what, message).await);
            }
            None => {
                return Err(ApiError::new(
                    StatusCode::NOT_FOUND,
                    "not_found",
                    "찾을 수 없습니다",
                ));
            }
        }
    }
    let sent = to_bytes(body, BODY_LIMIT).await.map_err(|_| {
        ApiError::new(
            StatusCode::PAYLOAD_TOO_LARGE,
            "too_large",
            "요청이 1MB를 넘습니다",
        )
    })?;
    let ready = asked(&parts.uri, op, key.customer_id)
        .and_then(|asked| Ok((asked, body_for(op, &sent, key.customer_id)?)));
    let (asked, body) = match ready {
        Ok(ready) => ready,
        Err(e) if e.status == StatusCode::FORBIDDEN.as_u16() => {
            return Err(refused(state, &parts.headers, &key, op.what, &e.message).await);
        }
        Err(e) => return Err(e),
    };

    let request_key = match (op.method == Method::GET, parts.headers.get(REQUEST_KEY)) {
        (false, Some(given)) => Some(api_requests::valid(given).ok_or_else(|| {
            ApiError::invalid("Idempotency-Key에는 영문, 숫자, 기호를 100자까지 넣을 수 있습니다")
        })?),
        _ => None,
    };
    if let Some(name) = &request_key {
        let digest = sha256_hex(&format!(
            "{} {rest}?{}\n{}",
            op.method,
            asked.query,
            String::from_utf8_lossy(&body)
        ));
        match api_requests::begin(&state.db, key.id, name, &digest, now).await? {
            Before::New => {}
            Before::Answered(status, answer) => {
                let status = StatusCode::from_u16(status).unwrap_or(StatusCode::OK);
                let mut response = told(status, answer);
                response
                    .headers_mut()
                    .insert(REPLAYED, HeaderValue::from_static("true"));
                return Ok(response);
            }
            Before::Going => {
                return Err(ApiError::conflict(
                    "in_progress",
                    "같은 고유값의 요청을 처리하고 있습니다. 잠시 뒤 다시 보내 주세요",
                ));
            }
            Before::Another => {
                return Err(ApiError::invalid(
                    "이 고유값은 내용이 다른 요청에 이미 썼습니다. 새 고유값을 넣어 주세요",
                ));
            }
        }
    }

    let mut to = led_to(op, &ids);
    if !asked.query.is_empty() {
        to = format!("{to}?{}", asked.query);
    }
    parts.uri = to.parse().map_err(ApiError::internal)?;
    parts.headers.remove(header::COOKIE);
    parts.headers.remove(header::AUTHORIZATION);
    parts.headers.remove(header::CONTENT_LENGTH);
    parts.headers.insert(
        header::CONTENT_TYPE,
        HeaderValue::from_static("application/json"),
    );
    parts.extensions.insert(CurrentAdmin::key(key.name.clone()));
    parts.extensions.insert(ByKey);
    let response = next.run(Request::from_parts(parts, Body::from(body))).await;

    let status = response.status();
    let bytes = to_bytes(response.into_body(), ANSWER_LIMIT)
        .await
        .map_err(ApiError::internal)?;
    let answer = match serde_json::from_slice::<Value>(&bytes) {
        Ok(v) if status.is_success() => shaped(op, &asked, key.customer_id, v)?.to_string(),
        Ok(v) => v.to_string(),
        // The words of the framework for a value of the wrong type.
        Err(_) => json!({ "code": "invalid_input", "message": String::from_utf8_lossy(&bytes) })
            .to_string(),
    };
    if let Some(name) = &request_key {
        api_requests::end(&state.db, key.id, name, status.as_u16(), &answer).await?;
    }
    Ok(told(status, answer))
}

/// Put on a request by this gate alone: the guard of the screens lets it by.
#[derive(Debug, Clone, Copy)]
pub struct ByKey;

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::api_key_event;
    use crate::services::summaries::testing;
    use reqwest::Client;
    use rstest::rstest;
    use sea_orm::{ActiveModelTrait, Set};
    use std::collections::{BTreeMap, BTreeSet};

    /// The whole server on a port of its own, with two customers.
    struct Server {
        state: AppState,
        at: String,
        own: i32,
        other: i32,
        /// A monitor of `other`.
        theirs: i32,
    }

    impl Server {
        async fn start() -> Self {
            let state = testing::state().await;
            let theirs = testing::monitor(&state.db).await;
            let own = customer::ActiveModel {
                name: Set("데브파이브(사내)".to_string()),
                is_default: Set(true),
                created_at: Set(Utc::now().fixed_offset()),
                ..Default::default()
            }
            .insert(&state.db)
            .await
            .unwrap();
            let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
            let at = format!("http://{}", listener.local_addr().unwrap());
            let app = crate::router(state.clone());
            tokio::spawn(async move { vespera::axum::serve(listener, app).await.unwrap() });
            Self {
                state,
                at,
                own: own.id,
                other: theirs.customer_id,
                theirs: theirs.id,
            }
        }

        async fn key(
            &self,
            role: ApiKeyRole,
            change: impl FnOnce(&mut api_key::ActiveModel),
        ) -> String {
            let key = api_keys::random_key();
            let mut am = api_key::ActiveModel {
                customer_id: Set(self.own),
                name: Set("배포 자동화".to_string()),
                key_hash: Set(sha256_hex(&key)),
                starts_with: Set(api_keys::starts_with(&key)),
                role: Set(role),
                created_at: Set(Utc::now().fixed_offset()),
                ..Default::default()
            };
            change(&mut am);
            am.insert(&self.state.db).await.unwrap();
            key
        }

        async fn send(
            &self,
            key: &str,
            method: Method,
            path: &str,
            body: Option<Value>,
            name: Option<&str>,
        ) -> (u16, Value, bool) {
            let mut req = Client::new()
                .request(method, format!("{}{path}", self.at))
                .bearer_auth(key);
            if let Some(body) = body {
                req = req.json(&body);
            }
            if let Some(name) = name {
                req = req.header(REQUEST_KEY, name);
            }
            let answer = req.send().await.unwrap();
            let (status, replayed) = (
                answer.status().as_u16(),
                answer.headers().contains_key(REPLAYED),
            );
            (status, answer.json().await.unwrap_or(Value::Null), replayed)
        }

        async fn get(&self, key: &str, path: &str) -> (u16, Value) {
            let (status, body, _) = self.send(key, Method::GET, path, None, None).await;
            (status, body)
        }

        async fn post(&self, key: &str, path: &str, body: Value) -> (u16, Value) {
            let (status, body, _) = self.send(key, Method::POST, path, Some(body), None).await;
            (status, body)
        }

        async fn told(&self) -> Vec<String> {
            api_key_event::Entity::find()
                .all(&self.state.db)
                .await
                .unwrap()
                .into_iter()
                .filter(|e| e.kind == ApiKeyEventKind::Refused)
                .map(|e| e.note)
                .collect()
        }
    }

    fn web(name: &str) -> Value {
        json!({
            "name": name, "kind": "http", "target": "https://devfive.kr", "intervalSeconds": 60,
            "timeoutSeconds": 10, "failureThreshold": 3, "recoveryThreshold": 1,
            "acceptedStatusCodes": "200-299", "tagNames": ["운영"], "channelIds": [],
        })
    }

    #[test]
    fn every_line_of_the_table_leads_to_a_route() {
        let spec: Value =
            serde_json::from_str(include_str!("../../../apps/front/openapi.json")).unwrap();
        for op in &OPS {
            let to = op.to.replace("{n}", "{update_id}");
            let methods = spec["paths"]
                .as_object()
                .unwrap()
                .iter()
                .find(|(path, _)| path.replace("{updateId}", "{update_id}") == to)
                .map(|(_, m)| m);
            let method = op.method.as_str().to_lowercase();
            assert!(
                methods.is_some_and(|m| m.get(&method).is_some()),
                "{} {}",
                op.method,
                op.to
            );
            // Its ids go over in the same order.
            assert_eq!(op.path.matches('{').count(), op.to.matches('{').count());
        }
    }

    /// "monitors[].name: string", down to the values that hold nothing more.
    fn fields(spec: &Value, schema: &Value, at: &str, seen: &[&str], out: &mut BTreeSet<String>) {
        if let Some(name) = schema["$ref"].as_str() {
            if !seen.contains(&name) {
                let found = spec
                    .pointer(name.trim_start_matches('#'))
                    .unwrap_or(&Value::Null);
                fields(spec, found, at, &[seen, &[name]].concat(), out);
            }
            return;
        }
        for one in ["allOf", "anyOf", "oneOf"] {
            for part in schema[one].as_array().into_iter().flatten() {
                if part["type"] != "null" {
                    fields(spec, part, at, seen, out);
                }
            }
        }
        if let Some(properties) = schema["properties"].as_object() {
            let needed = |name: &str| {
                schema["required"]
                    .as_array()
                    .is_some_and(|r| r.iter().any(|n| n == name))
            };
            for (name, inner) in properties {
                let mark = if needed(name) { "" } else { "?" };
                fields(spec, inner, &format!("{at}.{name}{mark}"), seen, out);
            }
        } else if !schema["items"].is_null() {
            fields(spec, &schema["items"], &format!("{at}[]"), seen, out);
        } else if let Some(values) = schema["enum"].as_array() {
            for value in values {
                out.insert(format!("{at} = {}", value.as_str().unwrap_or_default()));
            }
        } else if !schema["type"].is_null() {
            let kind = match &schema["type"] {
                Value::Array(kinds) => kinds
                    .iter()
                    .filter_map(Value::as_str)
                    .collect::<Vec<_>>()
                    .join("|"),
                kind => kind.as_str().unwrap_or_default().to_string(),
            };
            out.insert(format!("{at}: {kind}"));
        }
    }

    /// 같은 판 안에서는 기존 항목의 이름과 뜻을 바꾸지 않는다 (FR-039). The routes behind belong to the
    /// screens as well: a field renamed for them would break the programs of others unseen.
    #[test]
    fn names_and_meanings_stay_within_v1() {
        let spec: Value =
            serde_json::from_str(include_str!("../../../apps/front/openapi.json")).unwrap();
        let mut now: BTreeMap<String, BTreeSet<String>> = BTreeMap::new();
        for op in &OPS {
            let route = &spec["paths"][op.to.replace("{n}", "{update_id}")]
                [op.method.as_str().to_lowercase()];
            let mut lines = BTreeSet::new();
            let json = "application/json";
            fields(
                &spec,
                &route["requestBody"]["content"][json]["schema"],
                "sent",
                &[],
                &mut lines,
            );
            fields(
                &spec,
                &route["responses"]["200"]["content"][json]["schema"],
                "told",
                &[],
                &mut lines,
            );
            if op.shape == Shape::Quiet {
                lines.retain(|l| !l.starts_with("told.heartbeatPath"));
            }
            assert!(
                lines.iter().any(|l| l.starts_with("told")),
                "{} {}",
                op.method,
                op.path
            );
            now.insert(format!("{} {}", op.method, op.path), lines);
        }
        let path = concat!(env!("CARGO_MANIFEST_DIR"), "/v1.contract.json");
        if std::env::var("V1_CONTRACT").as_deref() == Ok("write") {
            let text = serde_json::to_string_pretty(&now).unwrap() + "\n";
            std::fs::write(path, text).unwrap();
        }
        let kept: BTreeMap<String, BTreeSet<String>> =
            serde_json::from_str(&std::fs::read_to_string(path).unwrap()).unwrap();
        for (op, lines) in &kept {
            let gone: Vec<_> = lines.difference(&now[op]).collect();
            assert!(
                gone.is_empty(),
                "{op} is changed for the programs that use it: {gone:?}"
            );
        }
        let none = BTreeSet::new();
        let new: Vec<_> = now
            .iter()
            .flat_map(|(op, lines)| {
                let kept = kept.get(op).unwrap_or(&none);
                lines.difference(kept).map(move |l| format!("{op} {l}"))
            })
            .collect();
        assert!(
            new.is_empty(),
            "something new: V1_CONTRACT=write cargo test names_and_meanings writes it down, and nothing \
             new may be needed in what is sent. {new:#?}"
        );
    }

    #[rstest]
    #[case::none("", "Authorization")]
    #[case::not_one("d24_nothing", "없는 API 키")]
    #[case::of_another_kind("uk_7Fa2Q9c1Lm4Zr8Tt2Wy6Hn3Bp5Kx0Dv", "없는 API 키")]
    #[tokio::test]
    async fn only_a_key_opens_it(#[case] key: &str, #[case] says: &str) {
        let server = Server::start().await;
        let mut req = Client::new()
            .get(format!("{}/api/v1/monitors", server.at))
            .header("cookie", format!("devup24_session={}", "a".repeat(64)));
        if !key.is_empty() {
            req = req.bearer_auth(key);
        }
        let answer = req.send().await.unwrap();
        assert_eq!(answer.status().as_u16(), 401);
        assert!(answer.text().await.unwrap().contains(says));
        // And a key opens nothing of the screens.
        let real = server.key(ApiKeyRole::Edit, |_| {}).await;
        assert_eq!(server.get(&real, "/api/monitors").await.0, 401);
    }

    #[tokio::test]
    async fn one_that_is_off_or_expired_is_refused_at_once() {
        let server = Server::start().await;
        let past = (Utc::now() - chrono::Duration::days(1)).fixed_offset();
        let off = server
            .key(ApiKeyRole::Edit, |k| k.turned_off_at = Set(Some(past)))
            .await;
        let expired = server
            .key(ApiKeyRole::Edit, |k| k.expires_at = Set(Some(past)))
            .await;
        for (key, says) in [(off, "꺼진 API 키입니다"), (expired, "만료된 API 키입니다")]
        {
            let (status, body) = server.get(&key, "/api/v1/monitors").await;
            assert_eq!((status, body["message"].as_str()), (401, Some(says)));
        }
    }

    #[tokio::test]
    async fn a_read_only_key_changes_nothing_and_is_told_of_once() {
        let server = Server::start().await;
        let key = server.key(ApiKeyRole::Read, |_| {}).await;
        assert_eq!(
            server.get(&key, "/api/v1/monitors").await,
            (200, json!({ "items": [], "next": null }))
        );
        for _ in 0..2 {
            let (status, body) = server.post(&key, "/api/v1/monitors", web("홈페이지")).await;
            assert_eq!((status, body["code"].as_str()), (403, Some("forbidden")));
        }
        assert_eq!(
            server.told().await,
            ["배포 자동화 · 데브파이브(사내) · 감시 대상 만들기"]
        );
        let row = api_key::Entity::find()
            .one(&server.state.db)
            .await
            .unwrap()
            .unwrap();
        assert!(row.last_used_at.is_some());
    }

    #[tokio::test]
    async fn nothing_of_another_customer_is_seen_or_changed() {
        let server = Server::start().await;
        let key = server.key(ApiKeyRole::Edit, |_| {}).await;
        let theirs = format!("/api/v1/monitors/{}", server.theirs);
        assert_eq!(server.get(&key, &theirs).await.0, 403);
        assert_eq!(
            server
                .send(&key, Method::DELETE, &theirs, None, None)
                .await
                .0,
            403
        );
        assert_eq!(
            server
                .get(
                    &key,
                    &format!("/api/v1/monitors?customerId={}", server.other)
                )
                .await
                .0,
            403
        );
        let mut body = web("홈페이지");
        body["customerId"] = json!(server.other);
        assert_eq!(server.post(&key, "/api/v1/monitors", body).await.0, 403);
        assert_eq!(server.get(&key, "/api/v1/monitors/9999").await.0, 404);
        let (_, customers) = server.get(&key, "/api/v1/customers").await;
        assert_eq!(customers["items"].as_array().unwrap().len(), 1);
        assert_eq!(customers["items"][0]["id"], server.own);
        assert!(
            monitor::Entity::find_by_id(server.theirs)
                .one(&server.state.db)
                .await
                .unwrap()
                .is_some()
        );
        // A key makes no key, and what is not in the table is not there.
        for path in [
            "/api/v1/keys",
            "/api/v1/settings",
            "/api/v1",
            "/api/v1/monitors/x",
        ] {
            assert_eq!(server.get(&key, path).await.0, 404, "{path}");
        }
        assert_eq!(
            server
                .send(&key, Method::DELETE, "/api/v1/monitors", None, None)
                .await
                .0,
            405
        );
    }

    #[tokio::test]
    async fn what_it_makes_is_its_customers_and_comes_in_pages() {
        let server = Server::start().await;
        let key = server.key(ApiKeyRole::Edit, |_| {}).await;
        for name in ["가", "나", "다"] {
            let (status, made) = server.post(&key, "/api/v1/monitors", web(name)).await;
            assert_eq!(
                (status, &made["customerId"]),
                (200, &json!(server.own)),
                "{made}"
            );
        }
        let names = |page: &Value| -> Vec<String> {
            page["items"]
                .as_array()
                .unwrap()
                .iter()
                .map(|m| m["name"].as_str().unwrap().to_string())
                .collect()
        };
        let (_, first) = server.get(&key, "/api/v1/monitors?limit=2").await;
        assert_eq!(names(&first), ["다", "나"]);
        let next = first["next"].as_str().unwrap();
        let (_, last) = server
            .get(&key, &format!("/api/v1/monitors?limit=2&cursor={next}"))
            .await;
        assert_eq!(
            (names(&last), &last["next"]),
            (vec!["가".to_string()], &Value::Null)
        );
        let (_, tags) = server.get(&key, "/api/v1/tags").await;
        assert_eq!(
            (&tags["items"][0]["name"], &tags["items"][0]["monitorCount"]),
            (&json!("운영"), &json!(3))
        );
        for bad in ["limit=0", "limit=101", "cursor=x"] {
            assert_eq!(
                server.get(&key, &format!("/api/v1/monitors?{bad}")).await.0,
                422,
                "{bad}"
            );
        }
        assert_eq!(
            server.get(&key, "/api/v1/maintenances?state=ended").await.0,
            200
        );
        assert_eq!(
            server.get(&key, "/api/v1/maintenances?state=x").await.0,
            422
        );
    }

    #[tokio::test]
    async fn checks_come_in_pages_that_new_ones_do_not_shift() {
        let server = Server::start().await;
        let key = server
            .key(ApiKeyRole::Read, |k| k.customer_id = Set(server.other))
            .await;
        let now = Utc::now();
        for i in 0..3 {
            testing::check(
                &server.state.db,
                server.theirs,
                now + chrono::Duration::seconds(i),
                None,
                false,
            )
            .await;
        }
        let path = format!("/api/v1/monitors/{}/checks?limit=2", server.theirs);
        let (_, first) = server.get(&key, &path).await;
        let next = first["next"].as_str().unwrap().to_string();
        testing::check(
            &server.state.db,
            server.theirs,
            now + chrono::Duration::seconds(9),
            None,
            false,
        )
        .await;
        let (_, last) = server.get(&key, &format!("{path}&cursor={next}")).await;
        assert_eq!(last["items"].as_array().unwrap().len(), 1);
        assert!(last["items"][0]["id"].as_i64() < next.parse().ok());
        assert_eq!(last["next"], Value::Null);
    }

    #[tokio::test]
    async fn the_signal_address_is_told_only_when_made() {
        let server = Server::start().await;
        let key = server.key(ApiKeyRole::Edit, |_| {}).await;
        let job = json!({
            "name": "백업", "kind": "heartbeat", "intervalSeconds": 3600, "timeoutSeconds": 300,
            "failureThreshold": 1, "recoveryThreshold": 1, "tagNames": [], "channelIds": [],
        });
        let (status, made) = server.post(&key, "/api/v1/monitors", job).await;
        assert_eq!(status, 200, "{made}");
        assert!(
            made["heartbeatPath"]
                .as_str()
                .unwrap()
                .starts_with("/api/push/")
        );
        let (_, seen) = server
            .get(&key, &format!("/api/v1/monitors/{}", made["id"]))
            .await;
        assert_eq!(
            (&seen["name"], seen.get("heartbeatPath")),
            (&json!("백업"), None)
        );
        // Who did it, in 이벤트.
        let pause = format!("/api/v1/monitors/{}/pause", made["id"]);
        assert_eq!(server.post(&key, &pause, json!({})).await.0, 200);
        let events = crate::models::monitor_event::Entity::find()
            .all(&server.state.db)
            .await
            .unwrap();
        assert!(
            events
                .iter()
                .any(|e| e.message.as_deref() == Some("API 키로 바꿈: 배포 자동화"))
        );
    }

    #[tokio::test]
    async fn the_same_request_is_done_once() {
        let server = Server::start().await;
        let key = server.key(ApiKeyRole::Edit, |_| {}).await;
        let make = async |name: &str, given: &str| {
            server
                .send(
                    &key,
                    Method::POST,
                    "/api/v1/monitors",
                    Some(web(name)),
                    Some(given),
                )
                .await
        };
        let (status, first, replayed) = make("홈페이지", "a-1").await;
        assert_eq!((status, replayed), (200, false), "{first}");
        assert_eq!(make("홈페이지", "a-1").await, (200, first, true));
        let (status, refused, _) = make("다른 것", "a-1").await;
        assert_eq!(status, 422);
        assert!(
            refused["message"]
                .as_str()
                .unwrap()
                .contains("내용이 다른 요청")
        );
        assert_eq!(make("홈페이지", "a 2").await.0, 422);
        // One that was refused may be sent again once it is put right.
        assert_eq!(make("", "a-3").await.0, 422);
        assert_eq!(make("고침", "a-3").await.0, 200);
        let (_, all) = server.get(&key, "/api/v1/monitors").await;
        assert_eq!(all["items"].as_array().unwrap().len(), 2);
    }

    #[tokio::test]
    async fn the_121st_in_a_minute_waits() {
        let server = Server::start().await;
        let key = server.key(ApiKeyRole::Read, |_| {}).await;
        let id = api_key::Entity::find()
            .one(&server.state.db)
            .await
            .unwrap()
            .unwrap()
            .id;
        for _ in 0..api_keys::A_MINUTE {
            server.state.api_keys.over_limit(id, Instant::now());
        }
        let answer = Client::new()
            .get(format!("{}/api/v1/monitors", server.at))
            .bearer_auth(&key)
            .send()
            .await
            .unwrap();
        assert_eq!(answer.status().as_u16(), 429);
        let wait: i64 = answer.headers()["retry-after"]
            .to_str()
            .unwrap()
            .parse()
            .unwrap();
        assert!((1..=60).contains(&wait));
    }
}
