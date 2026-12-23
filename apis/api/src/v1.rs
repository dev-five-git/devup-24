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

#[cfg(test)]
mod docs;
mod wrong;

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
    /// As List, but the route gives no more than what is asked for: there can be many (장애).
    Long,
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

    op(Method::GET, "/incidents", "/api/incidents", "장애 보기", Of::Key, Shape::Long),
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
        if op.shape == Shape::Long {
            // One more than the page holds, which tells that there is a next one.
            pairs.append_pair("limit", &(asked.limit + 1).to_string());
            if let Some(before) = asked.cursor {
                pairs.append_pair("before", &before.to_string());
            }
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
    // Passed over in silence, a page meant to stay hidden would be open to everybody.
    if of_page(op) && body.get(NOT_YET).is_some() {
        return Err(ApiError::invalid(format!(
            "{NOT_YET}는 아직 쓸 수 없습니다. 상태 페이지는 만들면 바로 게시됩니다"
        )));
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
        (Shape::List | Shape::Long, v) => page(list(v), asked.limit, asked.cursor),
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

/// A value a PUT may leave out, and what the route behind makes of it then.
struct Left {
    name: &'static str,
    /// As the answer tells it, in JSON.
    becomes: &'static str,
    goes: Goes,
}

#[derive(Debug, Clone, Copy)]
enum Goes {
    Alone,
    /// Part of this one: nothing to say of it where that is empty or emptied.
    With(&'static str),
    /// This one is sent in its place.
    Unless(&'static str),
}

const fn left(name: &'static str, becomes: &'static str, goes: Goes) -> Left {
    Left {
        name,
        becomes,
        goes,
    }
}

#[rustfmt::skip]
static OF_MONITOR: [Left; 23] = [
    left("target", "null", Goes::Alone),
    left("port", "null", Goes::Alone),
    left("renotifyMinutes", "null", Goes::Alone),
    left("httpMethod", "null", Goes::Alone),
    left("acceptedStatusCodes", "null", Goes::Alone),
    left("maxRedirects", "null", Goes::Alone),
    left("requestHeaders", "null", Goes::Alone),
    left("requestBody", "null", Goes::Alone),
    left("ignoreTlsErrors", "false", Goes::Alone),
    left("certExpiryAlertDays", "[30,14,7]", Goes::Alone),
    left("keyword", "null", Goes::Alone),
    left("keywordRule", "\"present\"", Goes::With("keyword")),
    left("keywordCaseSensitive", "false", Goes::With("keyword")),
    left("jsonPath", "null", Goes::Alone),
    left("jsonExpected", "null", Goes::Alone),
    left("jsonOperator", "null", Goes::Alone),
    left("dnsRecordType", "null", Goes::Alone),
    left("dnsResolver", "null", Goes::Alone),
    left("dnsExpected", "null", Goes::Alone),
    left("pingCount", "null", Goes::Alone),
    left("description", "null", Goes::Alone),
    left("tagNames", "[]", Goes::Alone),
    left("channelIds", "[]", Goes::Alone),
];

static OF_CHANNEL: [Left; 2] = [
    left("requestHeaders", "null", Goes::Alone),
    left("isDefault", "false", Goes::Alone),
];

#[rustfmt::skip]
static OF_PAGE: [Left; 7] = [
    left("description", "null", Goes::Alone),
    left("logoUrl", "null", Goes::Alone),
    left("logoAlt", "null", Goes::Alone),
    left("language", "\"ko\"", Goes::Alone),
    left("timezone", "null", Goes::Alone),
    left("footer", "null", Goes::Alone),
    left("monitors", "[]", Goes::Alone),
];

#[rustfmt::skip]
static OF_MAINTENANCE: [Left; 4] = [
    left("description", "null", Goes::Alone),
    left("starts", "null", Goes::Unless("repeat")),
    left("ends", "null", Goes::Unless("repeat")),
    left("repeat", "null", Goes::Alone),
];

static OF_NOTE: [Left; 1] = [left("note", "null", Goes::Alone)];

fn may_be_left_out(op: &Op) -> &'static [Left] {
    match (&op.method, op.path) {
        (&Method::PUT, "/monitors/{id}") => &OF_MONITOR,
        (&Method::PUT, "/channels/{id}") => &OF_CHANNEL,
        (&Method::PUT, "/status-pages/{id}") => &OF_PAGE,
        (&Method::PUT, "/maintenances/{id}") => &OF_MAINTENANCE,
        (&Method::PUT, "/incidents/{id}/note") => &OF_NOTE,
        _ => &[],
    }
}

fn empty(v: &Value) -> bool {
    match v {
        Value::Null => true,
        Value::String(s) => s.trim().is_empty(),
        Value::Array(items) => items.is_empty(),
        Value::Object(fields) => fields.is_empty(),
        _ => false,
    }
}

/// What is not in `sent` though it would change what there is `now`.
fn left_out(fields: &'static [Left], now: &Value, sent: &Value) -> Result<(), ApiError> {
    let mut names = Vec::new();
    let mut can_be_emptied = false;
    for f in fields {
        let becomes: Value = serde_json::from_str(f.becomes).map_err(ApiError::internal)?;
        // null says nothing of a yes or no.
        let given = sent
            .get(f.name)
            .is_some_and(|v| !(becomes.is_boolean() && v.is_null()));
        let counts = match f.goes {
            Goes::Alone => true,
            Goes::With(one) => !empty(&now[one]) && !sent.get(one).is_some_and(empty),
            Goes::Unless(one) => sent.get(one).is_none_or(empty),
        };
        let stays = now[f.name] == becomes || empty(&now[f.name]) && empty(&becomes);
        if counts && !given && !stays {
            names.push(f.name);
            can_be_emptied |= empty(&becomes);
        }
    }
    if names.is_empty() {
        return Ok(());
    }
    let how = if can_be_emptied {
        " 지우려면 null이나 빈 목록을 보내 주세요."
    } else {
        ""
    };
    Err(ApiError::invalid(format!(
        "빠진 값이 있습니다: {}.{how}",
        names.join(", ")
    )))
}

/// The body of a PUT, once nothing in it is missing (FR-039): a value somebody left out cuts off no
/// alert and empties no page. What there is now is asked of the route the key reads it by.
async fn complete(
    op: &Op,
    ids: &[i32],
    key: &api_key::Model,
    next: Next,
    body: Vec<u8>,
) -> Result<Vec<u8>, ApiError> {
    let fields = may_be_left_out(op);
    let (Some(id), Ok(mut sent)) = (ids.first(), serde_json::from_slice::<Value>(&body)) else {
        return Ok(body);
    };
    if fields.is_empty() || !sent.is_object() {
        return Ok(body);
    }
    let to = led_to(op, ids);
    let at = match op.of {
        Of::Channel => format!("/api/channels?customerId={}", key.customer_id),
        Of::Incident => to.trim_end_matches("/note").to_string(),
        _ => to,
    };
    let mut ask = Request::new(Body::empty());
    *ask.uri_mut() = at.parse().map_err(ApiError::internal)?;
    ask.extensions_mut()
        .insert(CurrentAdmin::key(key.name.clone()));
    ask.extensions_mut().insert(ByKey);
    let answer = next.run(ask).await;
    if !answer.status().is_success() {
        // The route says it better.
        return Ok(body);
    }
    let told = to_bytes(answer.into_body(), ANSWER_LIMIT)
        .await
        .map_err(ApiError::internal)?;
    let mut now: Value = serde_json::from_slice(&told).map_err(ApiError::internal)?;
    now = match op.of {
        Of::Channel => now
            .as_array_mut()
            .and_then(|all| all.iter_mut().find(|c| c["id"] == json!(id)))
            .map(Value::take)
            .unwrap_or_default(),
        Of::Incident => now["incident"].take(),
        _ => now,
    };
    tell_as_v1(op, &mut now);
    left_out(fields, &now, &sent)?;
    // null empties a list as well.
    for f in fields.iter().filter(|f| f.becomes == "[]") {
        if sent.get(f.name).is_some_and(Value::is_null) {
            sent[f.name] = json!([]);
        }
    }
    Ok(sent.to_string().into_bytes())
}

/// Whether a page is published is not of v1 yet: the screens neither show nor change it.
const NOT_YET: &str = "isPublished";

/// What the screens are told, in the words of v1: the names of the 태그 as they are sent (tagNames),
/// and nothing of NOT_YET.
fn tell_as_v1(op: &Op, told: &mut Value) {
    let change = |one: &mut Value| {
        let Some(fields) = one.as_object_mut() else {
            return;
        };
        if tells_tags(op)
            && let Some(tags) = fields.remove("tags")
        {
            fields.insert("tagNames".to_string(), tags);
        }
        if of_page(op) {
            fields.remove(NOT_YET);
        }
    };
    change(told);
    if let Some(items) = told.get_mut("items").and_then(Value::as_array_mut) {
        items.iter_mut().for_each(change);
    }
}

fn of_page(op: &Op) -> bool {
    matches!(op.path, "/status-pages" | "/status-pages/{id}")
}

fn tells_tags(op: &Op) -> bool {
    op.path.starts_with("/monitors") || op.path == "/maintenances"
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
    let body = complete(op, &ids, &key, next.clone(), body).await;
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
    // Kept for the words of what is refused in it.
    let sent = body.clone().unwrap_or_default();
    let response = match body {
        Ok(body) => next.run(Request::from_parts(parts, Body::from(body))).await,
        Err(e) => e.into_response(),
    };

    let mut status = response.status();
    let bytes = to_bytes(response.into_body(), ANSWER_LIMIT)
        .await
        .map_err(ApiError::internal)?;
    let answer = match serde_json::from_slice::<Value>(&bytes) {
        Ok(v) if status.is_success() => {
            let mut told = shaped(op, &asked, key.customer_id, v)?;
            tell_as_v1(op, &mut told);
            told.to_string()
        }
        Ok(v) => wrong::told(op, &sent, v).to_string(),
        // The framework could not read the body or the query, and says so in its own words.
        Err(_) => {
            if status == StatusCode::BAD_REQUEST {
                status = StatusCode::UNPROCESSABLE_ENTITY;
            }
            wrong::unread(op.method == Method::GET).to_string()
        }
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
    pub(super) struct Server {
        pub(super) state: AppState,
        at: String,
        pub(super) own: i32,
        other: i32,
        /// A monitor of `other`.
        pub(super) theirs: i32,
    }

    impl Server {
        pub(super) async fn start() -> Self {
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

        pub(super) async fn key(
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

        pub(super) async fn send(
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

        pub(super) async fn post(&self, key: &str, path: &str, body: Value) -> (u16, Value) {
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
            if tells_tags(op) {
                lines = lines
                    .into_iter()
                    .map(|l| l.replace(".tags[]:", ".tagNames[]:"))
                    .collect();
            }
            if of_page(op) {
                lines.retain(|l| !l.contains(NOT_YET));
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

    /// What was told, sent back: only the names the route takes.
    fn taken(op: &str, told: &Value) -> Value {
        let spec: Value =
            serde_json::from_str(include_str!("../../../apps/front/openapi.json")).unwrap();
        let names = sent_names(&spec, op);
        let mut back = told.clone();
        back.as_object_mut()
            .unwrap()
            .retain(|name, _| names.contains_key(name));
        back
    }

    /// The fields of a body by name, and whether each may be left out.
    fn sent_names(spec: &Value, to: &str) -> BTreeMap<String, bool> {
        let schema =
            &spec["paths"][to]["put"]["requestBody"]["content"]["application/json"]["schema"];
        let input = spec
            .pointer(schema["$ref"].as_str().unwrap().trim_start_matches('#'))
            .unwrap();
        let needed = input["required"].as_array().cloned().unwrap_or_default();
        input["properties"]
            .as_object()
            .unwrap()
            .keys()
            .map(|name| (name.clone(), !needed.contains(&json!(name))))
            .collect()
    }

    /// A field added to a route has to be put into the table as well.
    #[test]
    fn every_value_that_may_be_left_out_is_in_the_table() {
        let spec: Value =
            serde_json::from_str(include_str!("../../../apps/front/openapi.json")).unwrap();
        for op in OPS.iter().filter(|op| op.method == Method::PUT) {
            // Of the screens, kept when left out, or asked for by the route.
            let others = ["savedId", "webhookUrl", "naverWorks", "emailTo"];
            let optional: BTreeSet<String> =
                sent_names(&spec, &op.to.replace("{n}", "{update_id}"))
                    .into_iter()
                    .filter(|(name, optional)| *optional && !others.contains(&name.as_str()))
                    .map(|(name, _)| name)
                    .collect();
            let known = may_be_left_out(op)
                .iter()
                .map(|f| f.name.to_string())
                .collect();
            assert_eq!(optional, known, "{}", op.path);
        }
    }

    impl Server {
        async fn put(&self, key: &str, path: &str, body: &Value) -> (u16, Value) {
            let (status, told, _) = self
                .send(key, Method::PUT, path, Some(body.clone()), None)
                .await;
            (status, told)
        }

        async fn made(&self, key: &str, path: &str, body: Value) -> (String, Value) {
            let (status, told) = self.post(key, path, body).await;
            assert_eq!(status, 200, "{path} {told}");
            (format!("{path}/{}", told["id"]), told)
        }

        /// Sent back as it was told nothing changes; and without any one of its values it is refused,
        /// or nothing changes either. By a key of its own, since one may ask 120 times a minute.
        async fn stays(&self, at: &str, to: &str) {
            let key = &self.key(ApiKeyRole::Edit, |_| {}).await;
            let now = async || {
                // Of a channel there is only the list.
                let (path, id) = match at.strip_prefix("/api/v1/channels/") {
                    Some(id) => ("/api/v1/channels", id.parse::<i32>().ok()),
                    None => (at, None),
                };
                let (status, told) = self.get(key, path).await;
                assert_eq!(status, 200, "{at} {told}");
                match id {
                    Some(id) => {
                        let all = told["items"].as_array().unwrap();
                        taken(to, all.iter().find(|c| c["id"] == json!(id)).unwrap())
                    }
                    None => taken(to, &told),
                }
            };
            let was = now().await;
            let (status, told) = self.put(key, at, &was).await;
            assert_eq!(status, 200, "{at} {told}");
            assert_eq!(now().await, was, "{at} sent back");
            for name in was.as_object().unwrap().keys() {
                let mut without = was.clone();
                without.as_object_mut().unwrap().remove(name);
                let (status, told) = self.put(key, at, &without).await;
                assert!([200, 422].contains(&status), "{at} without {name}: {told}");
                assert_eq!(now().await, was, "{at} without {name}: {status} {told}");
            }
        }
    }

    #[tokio::test]
    async fn a_put_without_a_value_never_changes_it() {
        let server = Server::start().await;
        let key = server.key(ApiKeyRole::Edit, |_| {}).await;
        let hook = "https://wh.jandi.com/connect-api/webhook/123456/abcdef";
        let mail = json!({ "name": "당직 메일", "kind": "email", "isDefault": true,
            "emailTo": ["ops@devfive.kr", "night@devfive.kr"] });
        let (at, mail) = server.made(&key, "/api/v1/channels", mail).await;
        assert_eq!(
            mail["emailTo"],
            json!(["ops@devfive.kr", "night@devfive.kr"])
        );
        server.stays(&at, "/api/channels/{id}").await;
        let channel = json!({ "name": "운영방", "kind": "jandi", "webhookUrl": hook });
        let (at, channel) = server.made(&key, "/api/v1/channels", channel).await;
        assert_eq!(channel["emailTo"], json!([]));
        server.stays(&at, "/api/channels/{id}").await;
        let of = |kind: &str, more: Value| {
            let mut body = web(kind);
            body["kind"] = json!(kind);
            body["target"] = json!("127.0.0.1");
            body["channelIds"] = json!([channel["id"]]);
            for (name, value) in more.as_object().unwrap() {
                body[name] = value.clone();
            }
            body
        };
        let http = json!({
            "target": "http://127.0.0.1:9/", "httpMethod": "post", "acceptedStatusCodes": "200,204",
            "maxRedirects": 3, "requestHeaders": { "Authorization": "Bearer abcdef", "X-Site": "7" },
            "requestBody": "{}", "ignoreTlsErrors": true, "certExpiryAlertDays": [10],
            "keyword": "정상", "keywordRule": "absent", "keywordCaseSensitive": true,
            "renotifyMinutes": 60, "description": "첫 화면",
        });
        let every = [
            of("http", http),
            of(
                "http",
                json!({ "target": "http://127.0.0.1:9/", "certExpiryAlertDays": [] }),
            ),
            of(
                "json",
                json!({ "target": "http://127.0.0.1:9/", "jsonPath": "queue.size",
                    "jsonExpected": "10", "jsonOperator": "lt" }),
            ),
            of(
                "dns",
                json!({ "target": "devfive.kr", "dnsRecordType": "mx", "dnsResolver": "127.0.0.1",
                    "dnsExpected": "mail.devfive.kr" }),
            ),
            of("ping", json!({ "pingCount": 3 })),
            of("port", json!({ "port": 9 })),
            of(
                "heartbeat",
                json!({ "target": null, "intervalSeconds": 3600, "timeoutSeconds": 60 }),
            ),
        ];
        let to = "/api/monitors/{id}";
        for body in every {
            let (at, _) = server.made(&key, "/api/v1/monitors", body).await;
            server.stays(&at, to).await;
        }

        let (_, monitors) = server.get(&key, "/api/v1/monitors").await;
        let shown = json!([{ "monitorId": monitors["items"][0]["id"], "displayName": "홈페이지" }]);
        let page = json!({
            "slug": "not-yet", "title": "서비스 상태", "description": "지금 상태", "language": "en",
            "logoUrl": "https://devfive.kr/logo.png", "logoAlt": "데브파이브",
            "timezone": "Asia/Tokyo", "footer": "문의", "monitors": shown,
        });
        let (at, _) = server.made(&key, "/api/v1/status-pages", page).await;
        server.stays(&at, "/api/status-pages/{id}").await;

        let once = json!({
            "title": "서버 점검", "description": "잠시 멈춥니다", "timezone": "Asia/Seoul",
            "starts": "2090-01-02T03:00", "ends": "2090-01-02T04:00", "byTag": false,
            "monitorIds": [monitors["items"][0]["id"]], "tagNames": [], "pageIds": [], "noticeDays": 3,
        });
        let mut weekly = once.clone();
        weekly["byTag"] = json!(true);
        weekly["tagNames"] = json!(["운영"]);
        weekly["monitorIds"] = json!([]);
        weekly["repeat"] = json!({ "days": [1, 3], "at": "03:00", "lengthMinutes": 60,
            "until": null, "skipped": [] });
        weekly["starts"] = Value::Null;
        weekly["ends"] = Value::Null;
        for body in [once, weekly] {
            let (at, _) = server.made(&key, "/api/v1/maintenances", body).await;
            server.stays(&at, "/api/maintenances/{id}").await;
        }
    }

    /// By falling id, an old one still 진행 중 in its place, and to the very last.
    #[tokio::test]
    async fn every_incident_can_be_paged_to() {
        let server = Server::start().await;
        let key = server.key(ApiKeyRole::Edit, |_| {}).await;
        let mut monitor = web("홈페이지");
        monitor["target"] = json!("http://127.0.0.1:9/");
        let (_, monitor) = server.made(&key, "/api/v1/monitors", monitor).await;
        let id = i32::try_from(monitor["id"].as_i64().unwrap()).unwrap();
        let now = Utc::now().fixed_offset();
        let row = |monitor: i32, days: i64, ended: bool| {
            let started = now - chrono::Duration::days(days);
            incident::ActiveModel {
                monitor_id: Set(monitor),
                started_at: Set(started),
                resolved_at: Set(ended.then(|| started + chrono::Duration::minutes(5))),
                cause: Set(Some("응답 코드 503".to_string())),
                ..Default::default()
            }
        };
        let open = row(id, 90, false).insert(&server.state.db).await.unwrap();
        row(id, 60, true).insert(&server.state.db).await.unwrap();
        for _ in 0..12 {
            let some = (0..50).map(|_| row(id, 3, true));
            incident::Entity::insert_many(some)
                .exec(&server.state.db)
                .await
                .unwrap();
        }
        row(server.theirs, 1, true)
            .insert(&server.state.db)
            .await
            .unwrap();

        let all = async |more: &str| {
            let (mut ids, mut cursor) = (Vec::new(), String::new());
            loop {
                let path = format!("/api/v1/incidents?limit=100{more}{cursor}");
                let (status, page) = server.get(&key, &path).await;
                assert_eq!(status, 200, "{page}");
                let items = page["items"].as_array().unwrap();
                assert!(items.len() <= 100);
                ids.extend(items.iter().map(|i| i["id"].as_i64().unwrap()));
                match page["next"].as_str() {
                    Some(next) => cursor = format!("&cursor={next}"),
                    None => return ids,
                }
            }
        };
        let ids = all("").await;
        assert_eq!(ids.len(), 601);
        assert!(ids.windows(2).all(|w| w[0] > w[1]));
        assert_eq!(ids.last(), Some(&i64::from(open.id)));
        assert_eq!(all("&state=open").await, [i64::from(open.id)]);
        assert_eq!(all("&state=resolved").await.len(), 600);
        assert_eq!(all("&days=100").await.len(), 602);
        assert_eq!(all(&format!("&monitorId={}", server.theirs)).await.len(), 0);
    }

    /// The id of a turn led to another 점검 일정 when it was cancelled by it (유진 12/23).
    #[tokio::test]
    async fn the_lists_of_maintenances_say_whose_id_is_which() {
        let server = Server::start().await;
        let key = server.key(ApiKeyRole::Edit, |_| {}).await;
        let mut monitor = web("홈페이지");
        monitor["target"] = json!("http://127.0.0.1:9/");
        let (_, monitor) = server.made(&key, "/api/v1/monitors", monitor).await;
        let plan = |starts: &str| {
            json!({
                "title": "서버 점검", "timezone": "Asia/Seoul", "starts": starts,
                "ends": "2090-01-02T04:00", "byTag": false, "monitorIds": [monitor["id"]],
                "tagNames": [], "pageIds": [], "noticeDays": 3,
            })
        };
        let path = "/api/v1/maintenances";
        let (_, later) = server.made(&key, path, plan("2090-01-02T03:00")).await;
        let (_, going) = server.made(&key, path, plan("2026-01-02T03:00")).await;
        let first = async |state: &str| {
            let (_, page) = server.get(&key, &format!("{path}?state={state}")).await;
            page["items"][0].clone()
        };
        let upcoming = first("upcoming").await;
        assert_eq!(upcoming["maintenanceId"], later["id"]);
        assert_eq!(upcoming.get("turnId"), None);
        let running = first("running").await;
        assert_eq!(
            (&running["maintenanceId"], &running["turnId"]),
            (&going["id"], &running["id"])
        );
        assert_ne!(running["maintenanceId"], running["turnId"]);
        let turn = format!("{path}/turns/{}", running["turnId"]);
        assert_eq!(
            server
                .post(&key, &format!("{turn}/extend"), json!({}))
                .await
                .0,
            200
        );
        assert_eq!(
            server.post(&key, &format!("{turn}/end"), json!({})).await.0,
            200
        );
        assert_eq!(first("ended").await["turnId"], running["turnId"]);
    }

    /// 한글 is three bytes a letter: 660 of them were refused where 2,000 letters are allowed.
    #[tokio::test]
    async fn lengths_are_counted_in_letters() {
        let server = Server::start().await;
        let key = server.key(ApiKeyRole::Edit, |_| {}).await;
        for (name, most) in [
            ("description", 2000),
            ("jsonPath", 500),
            ("jsonExpected", 1000),
            ("dnsExpected", 1000),
        ] {
            for (letters, status) in [(most, 200), (most + 1, 422)] {
                let mut body = web("홈페이지");
                body["target"] = json!("http://127.0.0.1:9/");
                body[name] = json!("가".repeat(letters));
                let (got, told) = server.post(&key, "/api/v1/monitors", body).await;
                assert_eq!(got, status, "{name} {letters}: {told}");
            }
        }
    }

    #[tokio::test]
    async fn what_a_put_misses_is_named_and_null_empties_it() {
        let server = Server::start().await;
        let key = server.key(ApiKeyRole::Edit, |_| {}).await;
        // Of a page nothing says whether it is published, and nothing can.
        let page = json!({ "slug": "devfive", "title": "서비스 상태" });
        let (at, made) = server
            .made(&key, "/api/v1/status-pages", page.clone())
            .await;
        let (_, all) = server.get(&key, "/api/v1/status-pages").await;
        let (_, one) = server.get(&key, &at).await;
        for told in [&made, &one, &all["items"][0]] {
            assert_eq!(
                (&told["title"], told.get("isPublished")),
                (&json!("서비스 상태"), None)
            );
        }
        for published in [json!(false), json!(true), Value::Null] {
            let mut hidden = page.clone();
            hidden["isPublished"] = published;
            for (method, path) in [(Method::POST, "/api/v1/status-pages"), (Method::PUT, &at)] {
                let sent = Some(hidden.clone());
                let (status, told, _) = server.send(&key, method, path, sent, None).await;
                assert_eq!(status, 422, "{told}");
            }
        }

        let hook = "https://wh.jandi.com/connect-api/webhook/123456/abcdef";
        let channel =
            json!({ "name": "운영방", "kind": "jandi", "webhookUrl": hook, "isDefault": true });
        let (at, made) = server.made(&key, "/api/v1/channels", channel).await;
        let mut renamed = json!({ "name": "당직방", "kind": "jandi" });
        let (status, told) = server.put(&key, &at, &renamed).await;
        assert_eq!(
            (status, &told["message"]),
            (422, &json!("빠진 값이 있습니다: isDefault."))
        );
        renamed["isDefault"] = json!(true);
        let (status, told) = server.put(&key, &at, &renamed).await;
        assert_eq!((status, &told["name"]), (200, &json!("당직방")));
        assert_eq!(told["destination"], made["destination"]);

        let mut monitor = web("홈페이지");
        monitor["target"] = json!("http://127.0.0.1:9/");
        monitor["channelIds"] = json!([made["id"]]);
        monitor["keyword"] = json!("정상");
        monitor["keywordRule"] = json!("absent");
        let (at, _) = server.made(&key, "/api/v1/monitors", monitor.clone()).await;
        let mut less = monitor.clone();
        for name in ["channelIds", "tagNames", "keyword", "keywordRule"] {
            less.as_object_mut().unwrap().remove(name);
        }
        let named = "빠진 값이 있습니다: keyword, keywordRule, tagNames, channelIds. 지우려면 null이나 빈 \
                     목록을 보내 주세요.";
        let send = async |body: &Value| {
            let once = Some("rename-1");
            server
                .send(&key, Method::PUT, &at, Some(body.clone()), once)
                .await
        };
        let (status, told, _) = send(&less).await;
        assert_eq!((status, &told["message"]), (422, &json!(named)));
        let (_, now) = server.get(&key, &at).await;
        assert_eq!(
            (&now["channelIds"], &now["tagNames"], &now["keyword"]),
            (&json!([made["id"]]), &json!(["운영"]), &json!("정상"))
        );
        assert_eq!(now["tags"], Value::Null);
        // Put right, the same 고유값 will do; and what goes with the keyword goes with it.
        less["channelIds"] = Value::Null;
        less["tagNames"] = json!([]);
        less["keyword"] = Value::Null;
        let (status, told, _) = send(&less).await;
        assert_eq!(status, 200, "{told}");
        assert_eq!(
            (&told["channelIds"], &told["tagNames"], &told["keyword"]),
            (&json!([]), &json!([]), &Value::Null)
        );
        // Another customer's is refused as before, and what is not there is not found.
        let theirs = format!("/api/v1/monitors/{}", server.theirs);
        assert_eq!(server.put(&key, &theirs, &less).await.0, 403);
        assert_eq!(
            server.put(&key, "/api/v1/monitors/9999", &less).await.0,
            404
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
