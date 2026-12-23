//! Monitor CRUD, pause/resume, test run and history (SCR-03, SCR-04, SCR-05).

use std::collections::BTreeMap;
use std::net::IpAddr;

use chrono::{DateTime, Duration, Utc};
use garde::Validate;
use sea_orm::{
    ActiveModelTrait, ColumnTrait, ConnectionTrait, EntityTrait, IntoActiveModel, PaginatorTrait,
    QueryFilter, QueryOrder, QuerySelect, Set, TransactionTrait,
};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use vespera::Schema;
use vespera::Validated;
use vespera::axum::extract::{Path, Query, State};
use vespera::axum::{Extension, Json};

use crate::auth::{self, CurrentAdmin};
use crate::engine::check::{CheckSpec, JsonOperator, KeywordRule, parse_accepted};
use crate::engine::check::{FAILED, HEARTBEAT_FAILED, HEARTBEAT_RECEIVED, beside_change};
use crate::engine::same_lookup;
use crate::error::{ApiError, ApiResult};
use crate::models::monitor::{self, DnsRecordType, HttpMethod, MonitorKind, MonitorStatus};
use crate::models::monitor_event::{self, MonitorEventKind};
use crate::models::status_page_monitor;
use crate::models::{
    check_result, customer, incident, monitor_channel, monitor_tag, notification_channel, tag,
};
use crate::services::headers::{self, LostHeaders};
use crate::services::incidents;
use crate::services::maintenance;
use crate::services::stats::{self, Day, Span};
use crate::services::summaries::{self, DayCount};
use crate::services::{self, RecentCheck};
use crate::utils::AppState;

const RENOTIFY_CHOICES: [i32; 5] = [10, 30, 60, 360, 1440];

#[derive(Debug, Clone, Deserialize, Schema, Validate)]
#[serde(rename_all = "camelCase")]
pub struct MonitorInput {
    #[garde(range(min = 1))]
    pub customer_id: i32,
    #[garde(length(chars, min = 1, max = 100))]
    pub name: String,
    #[garde(skip)]
    pub kind: MonitorKind,
    /// URL for web/JSON, host for ping/port/DNS. Ignored for batch jobs.
    #[garde(length(max = 2048))]
    pub target: Option<String>,
    #[garde(range(min = 1, max = 65535))]
    pub port: Option<i32>,
    /// 확인 주기 20초~24시간; a batch job's 예상 주기 1분~30일 (validate_input).
    #[garde(range(min = 20, max = 2_592_000))]
    pub interval_seconds: i32,
    /// 시간 제한 1~300초; a batch job's 유예 시간 1분~하루 (validate_input).
    #[garde(range(min = 1, max = 86_400))]
    pub timeout_seconds: i32,
    #[garde(range(min = 1, max = 10))]
    pub failure_threshold: i32,
    #[garde(range(min = 1, max = 10))]
    pub recovery_threshold: i32,
    /// null (off) or 10, 30, 60, 360, 1440 minutes.
    #[garde(skip)]
    pub renotify_minutes: Option<i32>,
    #[garde(skip)]
    pub http_method: Option<HttpMethod>,
    #[garde(length(max = 100))]
    pub accepted_status_codes: Option<String>,
    #[garde(range(min = 0, max = 20))]
    pub max_redirects: Option<i32>,
    /// A secret one may be left as the dots it came with: the saved value stays.
    #[garde(skip)]
    pub request_headers: Option<BTreeMap<String, String>>,
    /// 지금 시험 while editing: the monitor whose saved headers the dots stand for.
    #[garde(skip)]
    pub saved_id: Option<i32>,
    #[garde(length(max = 65536))]
    pub request_body: Option<String>,
    #[serde(default)]
    #[garde(skip)]
    pub ignore_tls_errors: bool,
    #[garde(skip)]
    pub cert_expiry_alert_days: Option<Vec<i32>>,
    /// Web monitor only: text to look for in the response body. Empty or null turns the check off.
    #[garde(length(chars, max = 500))]
    pub keyword: Option<String>,
    /// present (default) = healthy when found, absent = healthy when not found.
    #[garde(skip)]
    pub keyword_rule: Option<KeywordRule>,
    #[serde(default)]
    #[garde(skip)]
    pub keyword_case_sensitive: bool,
    #[garde(length(chars, max = 500))]
    pub json_path: Option<String>,
    #[garde(length(chars, max = 1000))]
    pub json_expected: Option<String>,
    /// SCR-05-3 비교 방법. Default eq (같음); gt/lt compare numbers.
    #[garde(skip)]
    pub json_operator: Option<JsonOperator>,
    #[garde(skip)]
    pub dns_record_type: Option<DnsRecordType>,
    #[garde(length(max = 255))]
    pub dns_resolver: Option<String>,
    #[garde(length(chars, max = 1000))]
    pub dns_expected: Option<String>,
    /// SCR-05-5-3 보낼 횟수, 1~5. Default 1.
    #[garde(range(min = 1, max = 5))]
    pub ping_count: Option<i32>,
    #[garde(length(chars, max = 2000))]
    pub description: Option<String>,
    #[serde(default)]
    #[garde(skip)]
    pub tag_names: Vec<String>,
    #[serde(default)]
    #[garde(skip)]
    pub channel_ids: Vec<i32>,
}

fn non_empty(s: &Option<String>) -> Option<String> {
    s.as_deref()
        .map(str::trim)
        .filter(|v| !v.is_empty())
        .map(str::to_string)
}

/// Rules garde cannot express (cross-field and per-kind), with Korean messages.
pub fn validate_input(i: &MonitorInput) -> Result<(), ApiError> {
    if i.kind == MonitorKind::Heartbeat {
        if !(60..=2_592_000).contains(&i.interval_seconds) {
            return Err(ApiError::invalid(
                "예상 주기는 1분에서 30일 사이로 고릅니다",
            ));
        }
        if !(60..=86_400).contains(&i.timeout_seconds) {
            return Err(ApiError::invalid(
                "유예 시간은 1분에서 하루 사이로 고릅니다",
            ));
        }
    } else {
        if i.interval_seconds > 86_400 {
            return Err(ApiError::invalid("확인 주기는 24시간까지 고를 수 있습니다"));
        }
        if i.timeout_seconds > 300 {
            return Err(ApiError::invalid("시간 제한은 5분까지 고를 수 있습니다"));
        }
        if i.timeout_seconds >= i.interval_seconds {
            return Err(ApiError::invalid("시간 제한은 확인 주기보다 짧아야 합니다"));
        }
    }
    if let Some(m) = i.renotify_minutes
        && !RENOTIFY_CHOICES.contains(&m)
    {
        return Err(ApiError::invalid(
            "다시 알림 간격은 10분, 30분, 1시간, 6시간, 24시간 중에서 고릅니다",
        ));
    }
    if let Some(days) = &i.cert_expiry_alert_days
        && (days.len() > 10 || days.iter().any(|d| !(1..=365).contains(d)))
    {
        return Err(ApiError::invalid(
            "인증서 만료 알림은 1~365일 사이로 고릅니다",
        ));
    }
    if let Some(h) = &i.request_headers
        && h.len() > 50
    {
        return Err(ApiError::invalid("요청 머리글은 50개까지 넣을 수 있습니다"));
    }
    let target = non_empty(&i.target);
    match i.kind {
        MonitorKind::Http | MonitorKind::Json => {
            let t = target.ok_or_else(|| ApiError::invalid("주소를 입력해 주세요"))?;
            if !(t.starts_with("http://") || t.starts_with("https://")) {
                return Err(ApiError::invalid(
                    "주소는 http:// 또는 https://로 시작합니다",
                ));
            }
            if let Some(spec) = non_empty(&i.accepted_status_codes) {
                parse_accepted(&spec).map_err(ApiError::invalid)?;
            }
            if i.kind == MonitorKind::Json && non_empty(&i.keyword).is_some() {
                return Err(ApiError::invalid("응답 글자 확인은 웹 감시에서만 씁니다"));
            }
            if i.kind == MonitorKind::Json
                && matches!(i.json_operator, Some(JsonOperator::Gt | JsonOperator::Lt))
                && non_empty(&i.json_expected).is_none_or(|e| e.parse::<f64>().is_err())
            {
                return Err(ApiError::invalid("크다·작다는 숫자 기대값과 비교합니다"));
            }
        }
        MonitorKind::Port => {
            target.ok_or_else(|| ApiError::invalid("호스트를 입력해 주세요"))?;
            i.port
                .ok_or_else(|| ApiError::invalid("포트를 입력해 주세요"))?;
        }
        MonitorKind::Ping => {
            target.ok_or_else(|| ApiError::invalid("호스트를 입력해 주세요"))?;
        }
        MonitorKind::Dns => {
            target.ok_or_else(|| ApiError::invalid("도메인을 입력해 주세요"))?;
            if let Some(r) = non_empty(&i.dns_resolver)
                && r.parse::<IpAddr>().is_err()
            {
                return Err(ApiError::invalid("DNS 서버는 IP 주소로 입력합니다"));
            }
        }
        MonitorKind::Heartbeat => {}
    }
    Ok(())
}

impl From<&MonitorInput> for CheckSpec {
    fn from(i: &MonitorInput) -> Self {
        Self {
            kind: i.kind.clone(),
            target: non_empty(&i.target),
            port: i.port,
            interval_seconds: i.interval_seconds,
            timeout_seconds: i.timeout_seconds,
            http_method: i.http_method.clone(),
            accepted_status_codes: non_empty(&i.accepted_status_codes),
            max_redirects: i.max_redirects,
            request_headers: Ok(i
                .request_headers
                .as_ref()
                .filter(|h| !h.is_empty())
                .and_then(|h| serde_json::to_value(h).ok())),
            request_body: i.request_body.clone(),
            ignore_tls_errors: i.ignore_tls_errors,
            keyword: keyword_of(i),
            keyword_rule: keyword_of(i)
                .map(|_| i.keyword_rule.clone().unwrap_or(KeywordRule::Present)),
            keyword_case_sensitive: i.keyword_case_sensitive,
            json_path: non_empty(&i.json_path),
            json_expected: non_empty(&i.json_expected),
            json_operator: json_operator_of(i),
            dns_record_type: i.dns_record_type.clone(),
            dns_resolver: non_empty(&i.dns_resolver),
            dns_expected: non_empty(&i.dns_expected),
            ping_count: ping_count_of(i),
            created_at: Utc::now(),
        }
    }
}

/// Keyword applies to web monitors only; other kinds store none.
fn keyword_of(i: &MonitorInput) -> Option<String> {
    if i.kind == MonitorKind::Http {
        non_empty(&i.keyword)
    } else {
        None
    }
}

/// The comparison applies to JSON monitors only; other kinds store none.
fn json_operator_of(i: &MonitorInput) -> Option<JsonOperator> {
    (i.kind == MonitorKind::Json)
        .then(|| i.json_operator.clone())
        .flatten()
}

/// The count applies to Ping monitors only; other kinds store none.
fn ping_count_of(i: &MonitorInput) -> Option<i32> {
    (i.kind == MonitorKind::Ping)
        .then_some(i.ping_count)
        .flatten()
}

/// The headers as they are stored; `saved` is what the monitor has.
fn sealed_headers(i: &MonitorInput, saved: Option<&Value>) -> Result<Option<Value>, ApiError> {
    headers::seal(i.request_headers.as_ref(), saved)
        .map_err(|name| ApiError::invalid(format!("‘{name}’ 값을 다시 넣어 주세요")))
}

fn fill(am: &mut monitor::ActiveModel, i: &MonitorInput, headers: Option<Value>) {
    am.customer_id = Set(i.customer_id);
    am.name = Set(i.name.trim().to_string());
    am.kind = Set(i.kind.clone());
    am.target = Set(if i.kind == MonitorKind::Heartbeat {
        None
    } else {
        non_empty(&i.target)
    });
    am.port = Set(if i.kind == MonitorKind::Port {
        i.port
    } else {
        None
    });
    am.interval_seconds = Set(i.interval_seconds);
    am.timeout_seconds = Set(i.timeout_seconds);
    am.failure_threshold = Set(i.failure_threshold);
    am.recovery_threshold = Set(i.recovery_threshold);
    am.renotify_minutes = Set(i.renotify_minutes);
    am.http_method = Set(i.http_method.clone());
    am.accepted_status_codes = Set(non_empty(&i.accepted_status_codes));
    am.max_redirects = Set(i.max_redirects);
    am.request_headers = Set(headers);
    am.request_body = Set(i.request_body.clone().filter(|b| !b.is_empty()));
    am.ignore_tls_errors = Set(i.ignore_tls_errors);
    let has_keyword = keyword_of(i).is_some();
    am.keyword = Set(keyword_of(i));
    am.keyword_absent = Set(has_keyword.then(|| i.keyword_rule == Some(KeywordRule::Absent)));
    am.keyword_case_sensitive = Set(has_keyword.then_some(i.keyword_case_sensitive));
    am.cert_expiry_alert_days = Set(i
        .cert_expiry_alert_days
        .as_ref()
        .map(|d| serde_json::json!(d)));
    am.json_path = Set(non_empty(&i.json_path));
    am.json_expected = Set(non_empty(&i.json_expected));
    am.json_operator = Set(json_operator_of(i).map(|o| o.as_str().to_string()));
    am.dns_record_type = Set(i.dns_record_type.clone());
    am.dns_resolver = Set(non_empty(&i.dns_resolver));
    am.dns_expected = Set(non_empty(&i.dns_expected));
    am.ping_count = Set(ping_count_of(i));
    am.description = Set(non_empty(&i.description));
}

async fn ensure_customer<C: ConnectionTrait>(db: &C, id: i32) -> Result<(), ApiError> {
    customer::Entity::find_by_id(id)
        .one(db)
        .await?
        .ok_or_else(|| ApiError::not_found("고객"))?;
    Ok(())
}

/// Replaces tag and channel links. Tags are created per customer on demand.
async fn link<C: ConnectionTrait>(
    db: &C,
    monitor_id: i32,
    i: &MonitorInput,
) -> Result<(), ApiError> {
    monitor_tag::Entity::delete_many()
        .filter(monitor_tag::Column::MonitorId.eq(monitor_id))
        .exec(db)
        .await?;
    let mut names: Vec<String> = i
        .tag_names
        .iter()
        .map(|t| t.trim().to_string())
        .filter(|t| !t.is_empty())
        .collect();
    names.sort();
    names.dedup();
    if names.len() > 20 || names.iter().any(|n| n.chars().count() > 50) {
        return Err(ApiError::invalid(
            "태그는 20개까지, 각각 50자 이내로 넣습니다",
        ));
    }
    for name in names {
        let existing = tag::Entity::find()
            .filter(tag::Column::CustomerId.eq(i.customer_id))
            .filter(tag::Column::Name.eq(name.clone()))
            .one(db)
            .await?;
        let tag_id = match existing {
            Some(t) => t.id,
            None => {
                tag::ActiveModel {
                    customer_id: Set(i.customer_id),
                    name: Set(name),
                    created_at: Set(Utc::now().fixed_offset()),
                    ..Default::default()
                }
                .insert(db)
                .await?
                .id
            }
        };
        monitor_tag::ActiveModel {
            monitor_id: Set(monitor_id),
            tag_id: Set(tag_id),
        }
        .insert(db)
        .await?;
    }

    monitor_channel::Entity::delete_many()
        .filter(monitor_channel::Column::MonitorId.eq(monitor_id))
        .exec(db)
        .await?;
    let mut ids = i.channel_ids.clone();
    ids.sort_unstable();
    ids.dedup();
    if !ids.is_empty() {
        let valid = notification_channel::Entity::find()
            .filter(notification_channel::Column::Id.is_in(ids.clone()))
            .filter(notification_channel::Column::CustomerId.eq(i.customer_id))
            .count(db)
            .await?;
        if valid != ids.len() as u64 {
            return Err(ApiError::invalid("이 고객의 알림 채널만 고를 수 있습니다"));
        }
        for channel_id in ids {
            monitor_channel::ActiveModel {
                monitor_id: Set(monitor_id),
                channel_id: Set(channel_id),
            }
            .insert(db)
            .await?;
        }
    }
    Ok(())
}

#[derive(Debug, Deserialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct ListQuery {
    pub customer_id: Option<i32>,
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct MonitorListItem {
    pub id: i32,
    pub customer_id: i32,
    pub name: String,
    pub kind: MonitorKind,
    pub target: Option<String>,
    /// Port monitors: the port shown as "host : port".
    pub port: Option<i32>,
    /// DNS monitors: the record type shown as "name · A 레코드".
    pub dns_record_type: Option<DnsRecordType>,
    pub status: MonitorStatus,
    /// 확인 멈춤, whatever `status` last was: its token cannot be read (secret.key).
    pub checks_stopped: bool,
    pub last_checked_at: Option<DateTime<Utc>>,
    /// Batch jobs: when the job last called its push URL; null before the first signal.
    pub last_signal_at: Option<DateTime<Utc>>,
    pub last_latency_ms: Option<i32>,
    pub cert_expires_at: Option<DateTime<Utc>>,
    /// Percent with two decimals; null before the first check.
    pub uptime24h: Option<f64>,
    /// Last 30 checks, oldest first.
    pub recent: Vec<RecentCheck>,
    pub tags: Vec<String>,
}

#[vespera::route(get, tags = ["monitors"])]
pub async fn list(
    State(state): State<AppState>,
    Query(q): Query<ListQuery>,
) -> ApiResult<Vec<MonitorListItem>> {
    let mut query = monitor::Entity::find();
    if let Some(c) = q.customer_id {
        query = query.filter(monitor::Column::CustomerId.eq(c));
    }
    let mut rows = query.all(&state.db).await?;
    rows.sort_by(|a, b| {
        services::rank(a)
            .cmp(&services::rank(b))
            .then_with(|| a.name.cmp(&b.name))
    });
    let ids: Vec<i32> = rows.iter().map(|m| m.id).collect();
    let mut tags = services::tags_by_monitor(&state.db, &ids).await?;
    let mut out = Vec::with_capacity(rows.len());
    for m in rows {
        let last_signal_at = if m.kind == MonitorKind::Heartbeat {
            services::last_signal_at(&state.db, m.id).await?
        } else {
            None
        };
        out.push(MonitorListItem {
            checks_stopped: headers::stops_checks(&m),
            last_signal_at,
            port: m.port,
            dns_record_type: m.dns_record_type,
            uptime24h: services::uptime_24h(&state.db, m.id).await?,
            recent: services::recent_checks(&state.db, m.id, 30).await?,
            tags: tags.remove(&m.id).unwrap_or_default(),
            id: m.id,
            customer_id: m.customer_id,
            name: m.name,
            kind: m.kind,
            target: m.target,
            status: m.status,
            last_checked_at: m.last_checked_at.map(|t| t.with_timezone(&Utc)),
            last_latency_ms: m.last_latency_ms,
            cert_expires_at: m.cert_expires_at.map(|t| t.with_timezone(&Utc)),
        });
    }
    Ok(Json(out))
}

#[derive(Debug, Default, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct StatusCounts {
    pub total: i64,
    pub up: i64,
    pub down: i64,
    pub pending: i64,
    pub maintenance: i64,
    pub paused: i64,
    /// 확인 멈춤; not counted in the others.
    pub stopped: i64,
}

#[vespera::route(get, path = "/counts", tags = ["monitors"])]
pub async fn counts(
    State(state): State<AppState>,
    Query(q): Query<ListQuery>,
) -> ApiResult<StatusCounts> {
    let mut query = monitor::Entity::find();
    if let Some(c) = q.customer_id {
        query = query.filter(monitor::Column::CustomerId.eq(c));
    }
    let mut c = StatusCounts::default();
    for m in query.all(&state.db).await? {
        c.total += 1;
        if headers::stops_checks(&m) {
            c.stopped += 1;
            continue;
        }
        match m.status {
            MonitorStatus::Up => c.up += 1,
            MonitorStatus::Down => c.down += 1,
            MonitorStatus::Pending => c.pending += 1,
            MonitorStatus::Maintenance => c.maintenance += 1,
            MonitorStatus::Paused => c.paused += 1,
        }
    }
    Ok(Json(c))
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct Uptime {
    pub h24: Option<f64>,
    pub d7: Option<f64>,
    pub d30: Option<f64>,
    /// Average response time of the last 24 hours' successful checks (SCR-04 24시간 평균).
    pub avg_latency_24h: Option<i32>,
}

/// The latest push of a batch job (SCR-04-3 마지막 신호).
#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct LastSignal {
    pub at: DateTime<Utc>,
    /// false for a push with status=down.
    pub ok: bool,
    /// 소요 시간 from the push's ping.
    pub duration_seconds: Option<i32>,
    /// The job's msg, e.g. 백업 완료.
    pub note: Option<String>,
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct OpenIncident {
    pub id: i32,
    pub started_at: DateTime<Utc>,
    pub cause: Option<String>,
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct MonitorDetail {
    pub id: i32,
    pub customer_id: i32,
    pub name: String,
    pub kind: MonitorKind,
    pub target: Option<String>,
    pub port: Option<i32>,
    pub interval_seconds: i32,
    pub timeout_seconds: i32,
    pub failure_threshold: i32,
    pub recovery_threshold: i32,
    pub renotify_minutes: Option<i32>,
    pub http_method: Option<HttpMethod>,
    pub accepted_status_codes: Option<String>,
    pub max_redirects: Option<i32>,
    /// Secret ones as dots (Bearer ••••••••): they never leave the server.
    pub request_headers: BTreeMap<String, String>,
    /// 아이디 of the 기본 인증 in them.
    pub auth_user: Option<String>,
    /// Those of them that cannot be read any more (secret.key): empty, to be typed again.
    pub lost: Option<LostHeaders>,
    /// 확인 멈춤, whatever `status` last was.
    pub checks_stopped: bool,
    pub request_body: Option<String>,
    pub ignore_tls_errors: bool,
    pub cert_expiry_alert_days: Vec<i32>,
    pub keyword: Option<String>,
    pub keyword_rule: Option<KeywordRule>,
    pub keyword_case_sensitive: bool,
    pub json_path: Option<String>,
    pub json_expected: Option<String>,
    /// JSON only: eq (같음) when not set.
    pub json_operator: Option<JsonOperator>,
    pub dns_record_type: Option<DnsRecordType>,
    pub dns_resolver: Option<String>,
    pub dns_expected: Option<String>,
    /// Ping only: 1 when not set.
    pub ping_count: Option<i32>,
    pub description: Option<String>,
    pub status: MonitorStatus,
    pub last_checked_at: Option<DateTime<Utc>>,
    pub last_latency_ms: Option<i32>,
    pub cert_expires_at: Option<DateTime<Utc>>,
    /// "Let's Encrypt".
    pub cert_issuer: Option<String>,
    pub created_at: DateTime<Utc>,
    pub tags: Vec<String>,
    pub channel_ids: Vec<i32>,
    /// Batch jobs call GET or POST on this path (relative to the install URL).
    pub heartbeat_path: Option<String>,
    pub uptime: Uptime,
    pub open_incident: Option<OpenIncident>,
    /// Batch jobs only.
    pub last_signal: Option<LastSignal>,
}

async fn detail(state: &AppState, id: i32) -> Result<MonitorDetail, ApiError> {
    let m = monitor::Entity::find_by_id(id)
        .one(&state.db)
        .await?
        .ok_or_else(|| ApiError::not_found("감시 대상"))?;
    let now = Utc::now();
    let tags = services::tags_by_monitor(&state.db, &[id])
        .await?
        .remove(&id)
        .unwrap_or_default();
    let mut channel_ids: Vec<i32> = monitor_channel::Entity::find()
        .filter(monitor_channel::Column::MonitorId.eq(id))
        .all(&state.db)
        .await?
        .into_iter()
        .map(|l| l.channel_id)
        .collect();
    channel_ids.sort_unstable();
    let open = incident::Entity::find()
        .filter(incident::Column::MonitorId.eq(id))
        .filter(incident::Column::ResolvedAt.is_null())
        .order_by_desc(incident::Column::StartedAt)
        .one(&state.db)
        .await?
        .map(|i| OpenIncident {
            id: i.id,
            started_at: i.started_at.with_timezone(&Utc),
            cause: i.cause,
        });
    let last_signal = if m.kind == MonitorKind::Heartbeat {
        check_result::Entity::find()
            .filter(check_result::Column::MonitorId.eq(id))
            .filter(check_result::Column::Message.is_in([HEARTBEAT_RECEIVED, HEARTBEAT_FAILED]))
            .order_by_desc(check_result::Column::CheckedAt)
            .one(&state.db)
            .await?
            .map(|r| LastSignal {
                at: r.checked_at.with_timezone(&Utc),
                ok: r.ok,
                duration_seconds: r.duration_seconds,
                note: r.note,
            })
    } else {
        None
    };
    let latencies: Vec<i32> = check_result::Entity::find()
        .select_only()
        .column(check_result::Column::LatencyMs)
        .filter(check_result::Column::MonitorId.eq(id))
        .filter(check_result::Column::Ok.eq(true))
        .filter(check_result::Column::CheckedAt.gte((now - Duration::hours(24)).fixed_offset()))
        .into_tuple::<Option<i32>>()
        .all(&state.db)
        .await?
        .into_iter()
        .flatten()
        .collect();
    let uptime = Uptime {
        h24: services::uptime(&state.db, id, now - Duration::hours(24)).await?,
        // From the summaries: 원본 보관 기간 can be shorter than these.
        d7: summaries::since(&state.db, id, now - Duration::days(7))
            .await?
            .uptime(),
        d30: summaries::since(&state.db, id, now - Duration::days(30))
            .await?
            .uptime(),
        avg_latency_24h: stats::average_latency(&latencies),
    };
    let (request_headers, auth_user) = headers::shown(m.request_headers.as_ref());
    Ok(MonitorDetail {
        heartbeat_path: m.heartbeat_token.as_ref().map(|t| format!("/api/push/{t}")),
        lost: headers::lost(m.request_headers.as_ref()),
        checks_stopped: headers::stops_checks(&m),
        request_headers,
        auth_user,
        cert_expiry_alert_days: m
            .cert_expiry_alert_days
            .as_ref()
            .and_then(|v| serde_json::from_value(v.clone()).ok())
            .unwrap_or_else(|| vec![30, 14, 7]),
        id: m.id,
        customer_id: m.customer_id,
        name: m.name,
        kind: m.kind,
        target: m.target,
        port: m.port,
        interval_seconds: m.interval_seconds,
        timeout_seconds: m.timeout_seconds,
        failure_threshold: m.failure_threshold,
        recovery_threshold: m.recovery_threshold,
        renotify_minutes: m.renotify_minutes,
        http_method: m.http_method,
        accepted_status_codes: m.accepted_status_codes,
        max_redirects: m.max_redirects,
        request_body: m.request_body,
        ignore_tls_errors: m.ignore_tls_errors,
        keyword_rule: m
            .keyword
            .as_ref()
            .map(|_| KeywordRule::from_absent(m.keyword_absent)),
        keyword_case_sensitive: m.keyword_case_sensitive == Some(true),
        keyword: m.keyword,
        json_path: m.json_path,
        json_expected: m.json_expected,
        json_operator: JsonOperator::parse(m.json_operator.as_deref()),
        dns_record_type: m.dns_record_type,
        dns_resolver: m.dns_resolver,
        dns_expected: m.dns_expected,
        ping_count: m.ping_count,
        description: m.description,
        status: m.status,
        last_checked_at: m.last_checked_at.map(|t| t.with_timezone(&Utc)),
        last_latency_ms: m.last_latency_ms,
        cert_expires_at: m.cert_expires_at.map(|t| t.with_timezone(&Utc)),
        cert_issuer: m.cert_issuer,
        created_at: m.created_at.with_timezone(&Utc),
        tags,
        channel_ids,
        uptime,
        open_incident: open,
        last_signal,
    })
}

#[vespera::route(get, path = "/{id}", tags = ["monitors"], error_status = [404])]
pub async fn get_one(
    State(state): State<AppState>,
    Path(id): Path<i32>,
) -> ApiResult<MonitorDetail> {
    Ok(Json(detail(&state, id).await?))
}

/// [신호 주소 다시 만들기] (04-3): a new push token; the old address stops working at once.
#[vespera::route(post, path = "/{id}/heartbeat-token", tags = ["monitors"], error_status = [404])]
pub async fn rotate_heartbeat_token(
    State(state): State<AppState>,
    Path(id): Path<i32>,
) -> ApiResult<MonitorDetail> {
    let m = monitor::Entity::find_by_id(id)
        .one(&state.db)
        .await?
        .filter(|m| m.kind == MonitorKind::Heartbeat)
        .ok_or_else(|| ApiError::not_found("배치 작업"))?;
    let mut am: monitor::ActiveModel = m.into();
    am.heartbeat_token = Set(Some(auth::random_token()));
    am.update(&state.db).await?;
    Ok(Json(detail(&state, id).await?))
}

/// Puts a new monitor in, `headers` as they are stored. Its checks begin with `engine.reload`, once
/// it is committed.
pub async fn add<C: ConnectionTrait>(
    db: &C,
    input: &MonitorInput,
    headers: Option<Value>,
) -> Result<monitor::Model, ApiError> {
    validate_input(input)?;
    ensure_customer(db, input.customer_id).await?;
    let mut am = monitor::ActiveModel {
        status: Set(MonitorStatus::Pending),
        consecutive_failures: Set(0),
        consecutive_successes: Set(0),
        created_at: Set(Utc::now().fixed_offset()),
        heartbeat_token: Set((input.kind == MonitorKind::Heartbeat).then(auth::random_token)),
        ..Default::default()
    };
    fill(&mut am, input, headers);
    let m = am.insert(db).await?;
    link(db, m.id, input).await?;
    Ok(m)
}

/// Puts what is typed in place of what the monitor had; as with `add`, its checks go on with
/// `engine.reload`.
pub async fn change<C: ConnectionTrait>(
    db: &C,
    m: monitor::Model,
    input: &MonitorInput,
    headers: Option<Value>,
) -> Result<(), ApiError> {
    validate_input(input)?;
    ensure_customer(db, input.customer_id).await?;
    let id = m.id;
    let kind_changed = m.kind != input.kind;
    let had_token = m.heartbeat_token.is_some();
    let before = m.clone();
    let mut am = m.into_active_model();
    fill(&mut am, input, headers);
    if input.kind == MonitorKind::Heartbeat && !had_token {
        am.heartbeat_token = Set(Some(auth::random_token()));
    } else if input.kind != MonitorKind::Heartbeat {
        am.heartbeat_token = Set(None);
    }
    if kind_changed {
        am.consecutive_failures = Set(0);
        am.consecutive_successes = Set(0);
        am.cert_expires_at = Set(None);
        am.cert_alerted_days = Set(None);
    }
    am.updated_at = Set(Some(Utc::now().fixed_offset()));
    let now = am.update(db).await?;
    if !same_lookup(&before, &now) {
        // Its next answer is the first one: another question is no 값 바뀜.
        let mut am = now.into_active_model();
        am.dns_answers = Set(None);
        am.update(db).await?;
    }
    link(db, id, input).await
}

#[vespera::route(post, tags = ["monitors"], error_status = [404, 422])]
pub async fn create(
    State(state): State<AppState>,
    Validated(Json(input)): Validated<Json<MonitorInput>>,
) -> ApiResult<MonitorDetail> {
    let txn = state.db.begin().await?;
    let m = add(&txn, &input, sealed_headers(&input, None)?).await?;
    txn.commit().await?;
    state.engine.reload(m.id);
    Ok(Json(detail(&state, m.id).await?))
}

#[vespera::route(put, path = "/{id}", tags = ["monitors"], error_status = [404, 422])]
pub async fn update(
    State(state): State<AppState>,
    Path(id): Path<i32>,
    Validated(Json(input)): Validated<Json<MonitorInput>>,
) -> ApiResult<MonitorDetail> {
    let txn = state.db.begin().await?;
    let m = monitor::Entity::find_by_id(id)
        .one(&txn)
        .await?
        .ok_or_else(|| ApiError::not_found("감시 대상"))?;
    let headers = sealed_headers(&input, m.request_headers.as_ref())?;
    change(&txn, m, &input, headers).await?;
    txn.commit().await?;
    state.engine.reload(id);
    Ok(Json(detail(&state, id).await?))
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct Deleted {
    pub id: i32,
}

#[vespera::route(delete, path = "/{id}", tags = ["monitors"], error_status = [404])]
pub async fn delete(State(state): State<AppState>, Path(id): Path<i32>) -> ApiResult<Deleted> {
    let res = monitor::Entity::delete_by_id(id).exec(&state.db).await?;
    if res.rows_affected == 0 {
        return Err(ApiError::not_found("감시 대상"));
    }
    state.engine.remove(id);
    Ok(Json(Deleted { id }))
}

/// Pauses or resumes one monitor; the event says who did it (`by`: "바꾼 사람: admin"). A pause
/// closes the outage going on (감시 중지로 종료). Returns how many it closed, or None when the
/// monitor already was as asked.
async fn set_paused(
    state: &AppState,
    id: i32,
    paused: bool,
    by: String,
) -> Result<Option<i32>, ApiError> {
    let now = Utc::now().fixed_offset();
    let txn = state.db.begin().await?;
    // Resumed while a 점검 for it goes on: 점검 중 until that ends (FR-037).
    let resumed_as = if maintenance::covered(&txn, &[id]).await?.contains(&id) {
        MonitorStatus::Maintenance
    } else {
        MonitorStatus::Pending
    };
    // Asked and changed in one statement: a check that ends right now cannot come in between.
    let changed = monitor::Entity::update_many()
        .set(monitor::ActiveModel {
            status: Set(if paused {
                MonitorStatus::Paused
            } else {
                resumed_as
            }),
            consecutive_failures: Set(0),
            consecutive_successes: Set(0),
            updated_at: Set(Some(now)),
            ..Default::default()
        })
        .filter(monitor::Column::Id.eq(id))
        .filter(if paused {
            monitor::Column::Status.ne(MonitorStatus::Paused)
        } else {
            monitor::Column::Status.eq(MonitorStatus::Paused)
        })
        .exec(&txn)
        .await?
        .rows_affected
        > 0;
    let customer_id = monitor::Entity::find_by_id(id)
        .one(&txn)
        .await?
        .ok_or_else(|| ApiError::not_found("감시 대상"))?
        .customer_id;
    if !changed {
        return Ok(None);
    }
    let closed = if paused {
        incidents::close_by_pause(&txn, id, now).await?
    } else {
        0
    };
    monitor_event::ActiveModel {
        customer_id: Set(customer_id),
        monitor_id: Set(id),
        kind: Set(if paused {
            MonitorEventKind::Paused
        } else {
            MonitorEventKind::Resumed
        }),
        message: Set(Some(by)),
        occurred_at: Set(now),
        ..Default::default()
    }
    .insert(&txn)
    .await?;
    txn.commit().await?;
    state.engine.reload(id);
    Ok(Some(closed))
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct PauseResult {
    /// Outages the pause closed (감시 중지로 종료), for the second line of the toast.
    pub closed_incidents: i32,
}

#[vespera::route(post, path = "/{id}/pause", tags = ["monitors"], error_status = [404])]
pub async fn pause(
    State(state): State<AppState>,
    Extension(admin): Extension<CurrentAdmin>,
    Path(id): Path<i32>,
) -> ApiResult<PauseResult> {
    let closed = set_paused(&state, id, true, admin.changed()).await?;
    Ok(Json(PauseResult {
        closed_incidents: closed.unwrap_or(0),
    }))
}

#[vespera::route(post, path = "/{id}/resume", tags = ["monitors"], error_status = [404])]
pub async fn resume(
    State(state): State<AppState>,
    Extension(admin): Extension<CurrentAdmin>,
    Path(id): Path<i32>,
) -> ApiResult<MonitorDetail> {
    set_paused(&state, id, false, admin.changed()).await?;
    Ok(Json(detail(&state, id).await?))
}

#[derive(Debug, Clone, Deserialize, Serialize, Schema, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum BulkAction {
    Pause,
    Resume,
}

#[derive(Debug, Deserialize, Schema, Validate)]
#[serde(rename_all = "camelCase")]
pub struct BulkRequest {
    #[garde(length(min = 1, max = 500))]
    pub ids: Vec<i32>,
    #[garde(skip)]
    pub action: BulkAction,
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct BulkResult {
    pub changed: i32,
    /// Monitors that could not be changed (e.g. deleted meanwhile); the rest still apply.
    pub failed: Vec<i32>,
    /// Outages the pauses closed (감시 중지로 종료).
    pub closed_incidents: i32,
}

/// SCR-03-9: pause or resume several monitors at once.
#[vespera::route(post, path = "/bulk", tags = ["monitors"], error_status = [404, 422])]
pub async fn bulk(
    State(state): State<AppState>,
    Extension(admin): Extension<CurrentAdmin>,
    Validated(Json(req)): Validated<Json<BulkRequest>>,
) -> ApiResult<BulkResult> {
    let pause = req.action == BulkAction::Pause;
    let mut out = BulkResult {
        changed: 0,
        failed: Vec::new(),
        closed_incidents: 0,
    };
    for id in req.ids {
        match set_paused(&state, id, pause, admin.changed()).await {
            Ok(Some(closed)) => {
                out.changed += 1;
                out.closed_incidents += closed;
            }
            Ok(None) => {}
            Err(_) => out.failed.push(id),
        }
    }
    Ok(Json(out))
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct TestResult {
    pub ok: bool,
    pub status_code: Option<i32>,
    pub latency_ms: Option<i32>,
    /// Raw detail, kept for 상세 확인 기록 only.
    pub message: Option<String>,
    /// What the screen shows (05 시험 결과): the result or 실패 이유 문구.
    pub summary: Option<String>,
    pub cert_expires_at: Option<DateTime<Utc>>,
    /// What the check saw, for the result line: the JSON value, or the DNS answers.
    pub observed: Vec<String>,
    /// Ping only: replies received and pings sent (응답 1/1).
    pub replies: Option<i32>,
    pub sent: Option<i32>,
    /// JSON only: the body as received (first 256KB), for [응답 보기] (05-3).
    pub body: Option<String>,
    pub tested_at: DateTime<Utc>,
}

/// SCR-05 "지금 시험": runs one check with unsaved input.
#[vespera::route(post, path = "/test", tags = ["monitors"], error_status = [422])]
pub async fn test(
    State(state): State<AppState>,
    Validated(Json(input)): Validated<Json<MonitorInput>>,
) -> ApiResult<TestResult> {
    validate_input(&input)?;
    if input.kind == MonitorKind::Heartbeat {
        return Err(ApiError::invalid(
            "배치 작업 감시는 작업이 신호를 보내야 확인할 수 있습니다",
        ));
    }
    let saved = match input.saved_id {
        Some(id) => monitor::Entity::find_by_id(id).one(&state.db).await?,
        None => None,
    };
    let sealed = sealed_headers(
        &input,
        saved.as_ref().and_then(|m| m.request_headers.as_ref()),
    )?;
    let spec = CheckSpec {
        request_headers: headers::open(sealed.as_ref()),
        ..CheckSpec::from(&input)
    };
    let o = state.engine.check_once(&spec).await;
    Ok(Json(TestResult {
        ok: o.ok,
        status_code: o.status_code,
        latency_ms: o.latency_ms,
        summary: o.headline(),
        message: o.message,
        cert_expires_at: o.cert_expires_at,
        observed: o.observed,
        replies: o.replies.map(|(got, _)| got),
        sent: o.replies.map(|(_, sent)| sent),
        body: o.body,
        tested_at: Utc::now(),
    }))
}

#[derive(Debug, Deserialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct ChecksQuery {
    /// 1 to 2160 (90 days). Default 24.
    pub hours: Option<i64>,
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct CheckPoint {
    pub at: DateTime<Utc>,
    /// 1.0 or 0.0 for a single check; the success ratio for a bucket.
    pub ok_ratio: f64,
    pub latency_ms: Option<i32>,
    pub count: i32,
    pub message: Option<String>,
    /// What screens show (실패 이유 문구 for a failure); never the raw error.
    pub summary: Option<String>,
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct ChecksResponse {
    /// 0 for raw checks, 3600 for hourly buckets.
    pub bucket_seconds: i64,
    pub points: Vec<CheckPoint>,
}

pub fn bucket_hourly(rows: &[(DateTime<Utc>, bool, Option<i32>)]) -> Vec<CheckPoint> {
    let mut buckets: BTreeMap<i64, (i32, i32, i64, i32)> = BTreeMap::new();
    for (at, ok, latency) in rows {
        let key = at.timestamp() - at.timestamp().rem_euclid(3600);
        let e = buckets.entry(key).or_insert((0, 0, 0, 0));
        e.0 += 1;
        if *ok {
            e.1 += 1;
        }
        if let Some(l) = latency {
            e.2 += i64::from(*l);
            e.3 += 1;
        }
    }
    buckets
        .into_iter()
        .filter_map(|(k, (n, ok, lat_sum, lat_n))| {
            Some(CheckPoint {
                at: DateTime::<Utc>::from_timestamp(k, 0)?,
                ok_ratio: f64::from(ok) / f64::from(n),
                latency_ms: (lat_n > 0)
                    .then(|| i32::try_from(lat_sum / i64::from(lat_n)).unwrap_or(i32::MAX)),
                count: n,
                message: None,
                summary: None,
            })
        })
        .collect()
}

/// SCR-04 응답 시간 그래프: raw points up to 24 h, hourly buckets beyond.
#[vespera::route(get, path = "/{id}/checks", tags = ["monitors"], error_status = [404])]
pub async fn checks(
    State(state): State<AppState>,
    Path(id): Path<i32>,
    Query(q): Query<ChecksQuery>,
) -> ApiResult<ChecksResponse> {
    monitor::Entity::find_by_id(id)
        .one(&state.db)
        .await?
        .ok_or_else(|| ApiError::not_found("감시 대상"))?;
    let hours = q.hours.unwrap_or(24).clamp(1, 2160);
    let rows = check_result::Entity::find()
        .filter(check_result::Column::MonitorId.eq(id))
        .filter(
            check_result::Column::CheckedAt
                .gte((Utc::now() - Duration::hours(hours)).fixed_offset()),
        )
        .order_by_asc(check_result::Column::CheckedAt)
        .all(&state.db)
        .await?;
    if hours <= 24 {
        return Ok(Json(ChecksResponse {
            bucket_seconds: 0,
            points: rows
                .into_iter()
                .map(|r| CheckPoint {
                    at: r.checked_at.with_timezone(&Utc),
                    ok_ratio: if r.ok { 1.0 } else { 0.0 },
                    latency_ms: r.latency_ms,
                    count: 1,
                    message: r.message,
                    summary: r.summary,
                })
                .collect(),
        }));
    }
    let tuples: Vec<(DateTime<Utc>, bool, Option<i32>)> = rows
        .into_iter()
        .map(|r| (r.checked_at.with_timezone(&Utc), r.ok, r.latency_ms))
        .collect();
    Ok(Json(ChecksResponse {
        bucket_seconds: 3600,
        points: bucket_hourly(&tuples),
    }))
}

#[derive(Debug, Deserialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct HistoryQuery {
    /// From 1. Default 1.
    pub page: Option<u64>,
    /// 실패만 보기.
    pub failed_only: Option<bool>,
    /// Rows a page (1 to 100). Default 10; Mobile 360 asks for 4 + 10 a press of 더 보기 (04-M).
    pub page_size: Option<u64>,
    /// Only those older than this id: pages that new checks do not shift (/api/v1).
    pub before: Option<i64>,
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct HistoryItem {
    pub id: i64,
    pub checked_at: DateTime<Utc>,
    pub ok: bool,
    pub latency_ms: Option<i32>,
    /// 내용: the result of a success, 실패 이유 문구 of a failure (never the raw error). Batch
    /// jobs: the job's msg, "-" without one; a failure leads with its 실패 이유 문구.
    pub text: String,
    /// Batch jobs: how long the job ran (소요 시간), from the push's ping.
    pub duration_seconds: Option<i32>,
    /// The first 200 characters of what was received, when its text or JSON value was not as
    /// expected. To be shown as text, never as HTML.
    pub received: Option<String>,
    /// DNS: '203.0.113.7 → 203.0.113.10' when the answer is not the one before.
    pub value_change: Option<String>,
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct HistoryPage {
    pub items: Vec<HistoryItem>,
    pub page: u64,
    pub page_size: u64,
    pub total: u64,
}

pub const HISTORY_PAGE_SIZE: u64 = 10;

/// SCR-04 최근 확인 기록: newest first, ten per page, optionally failures only.
#[vespera::route(get, path = "/{id}/history", tags = ["monitors"], error_status = [404])]
pub async fn history(
    State(state): State<AppState>,
    Path(id): Path<i32>,
    Query(q): Query<HistoryQuery>,
) -> ApiResult<HistoryPage> {
    let m = monitor::Entity::find_by_id(id)
        .one(&state.db)
        .await?
        .ok_or_else(|| ApiError::not_found("감시 대상"))?;
    let job = m.kind == MonitorKind::Heartbeat;
    let size = q.page_size.unwrap_or(HISTORY_PAGE_SIZE).clamp(1, 100);
    let mut query = check_result::Entity::find().filter(check_result::Column::MonitorId.eq(id));
    if q.failed_only == Some(true) {
        query = query.filter(check_result::Column::Ok.eq(false));
    } else if job {
        // 받은 신호 (04-3): the pushes and the missed windows, not every quiet re-check.
        query = query.filter(
            sea_orm::Condition::any()
                .add(check_result::Column::Message.eq(HEARTBEAT_RECEIVED))
                .add(check_result::Column::Ok.eq(false)),
        );
    }
    if let Some(before) = q.before {
        query = query.filter(check_result::Column::Id.lt(before));
    }
    let pages = query
        .order_by_desc(check_result::Column::CheckedAt)
        .order_by_desc(check_result::Column::Id)
        .paginate(&state.db, size);
    let total = pages.num_items().await?;
    let page = q.page.unwrap_or(1).max(1);
    let items = pages
        .fetch_page(page - 1)
        .await?
        .into_iter()
        .map(|r| HistoryItem {
            id: r.id,
            text: beside_change(history_text(job, &r), r.ok, r.value_change.as_deref()),
            checked_at: r.checked_at.with_timezone(&Utc),
            ok: r.ok,
            latency_ms: r.latency_ms,
            duration_seconds: r.duration_seconds,
            received: r.received,
            value_change: r.value_change,
        })
        .collect();
    Ok(Json(HistoryPage {
        items,
        page,
        page_size: size,
        total,
    }))
}

/// 내용 of 최근 확인 기록, or 메시지 of 받은 신호 for a batch job.
fn history_text(job: bool, r: &check_result::Model) -> String {
    let reason = || {
        r.summary.clone().unwrap_or_else(|| {
            if r.ok {
                r.message.clone().unwrap_or_default()
            } else {
                FAILED.to_string()
            }
        })
    };
    match (job, r.ok, &r.note) {
        (true, true, Some(note)) => note.clone(),
        (true, true, None) => "-".to_string(),
        (true, false, Some(note)) => format!("{} · {note}", reason()),
        _ => reason(),
    }
}

#[derive(Debug, Deserialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct DailyQuery {
    /// 7, 30 or 90 (1 to 90). Default 30.
    pub days: Option<i64>,
    /// The install's UTC offset in minutes for local days, e.g. 540 for Asia/Seoul. Default 0.
    pub offset_minutes: Option<i32>,
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct DailyView {
    /// Oldest first, ending today.
    pub days: Vec<Day>,
    /// "90일 가용률 99.96%".
    pub uptime: Option<f64>,
    /// "장애 2번, 합계 18분".
    pub incident_count: u32,
    pub incident_seconds: i64,
    /// 기록 시작일: the first check ever recorded.
    pub first_checked_at: Option<DateTime<Utc>>,
}

/// SCR-04 for 7 days and more (04-5): one bar per local day and the daily average response time.
#[vespera::route(get, path = "/{id}/daily", tags = ["monitors"], error_status = [404])]
pub async fn daily(
    State(state): State<AppState>,
    Path(id): Path<i32>,
    Query(q): Query<DailyQuery>,
) -> ApiResult<DailyView> {
    monitor::Entity::find_by_id(id)
        .one(&state.db)
        .await?
        .ok_or_else(|| ApiError::not_found("감시 대상"))?;
    let days = q.days.unwrap_or(30).clamp(1, 90);
    let offset_minutes = q.offset_minutes.unwrap_or(0).clamp(-840, 840);
    let offset = chrono::FixedOffset::east_opt(offset_minutes * 60)
        .ok_or_else(|| ApiError::invalid("시간대가 맞지 않습니다"))?;
    let now = Utc::now();
    let from = now - Duration::days(days + 1);
    let counted: Vec<DayCount> = summaries::days(&state.db, &[id], from, offset_minutes)
        .await?
        .into_iter()
        .map(|(_, day)| day)
        .collect();
    let spans: Vec<Span> = incident::Entity::find()
        .filter(incident::Column::MonitorId.eq(id))
        .filter(
            sea_orm::Condition::any()
                .add(incident::Column::ResolvedAt.is_null())
                .add(incident::Column::ResolvedAt.gte(from.fixed_offset())),
        )
        .order_by_asc(incident::Column::StartedAt)
        .all(&state.db)
        .await?
        .into_iter()
        .map(|i| Span {
            started_at: i.started_at.with_timezone(&Utc),
            resolved_at: i.resolved_at.map(|t| t.with_timezone(&Utc)),
        })
        .collect();
    let day_list = stats::daily(&counted, &spans, offset, days, now);
    // Outages that touch the shown days ("장애 2번").
    let window_start = day_list
        .first()
        .and_then(|d| chrono::NaiveDate::parse_from_str(&d.date, "%Y-%m-%d").ok())
        .and_then(|d| d.and_hms_opt(0, 0, 0))
        .and_then(|t| t.and_local_timezone(offset).single())
        .map_or(from, |t| t.with_timezone(&Utc));
    let in_range = spans
        .iter()
        .filter(|s| s.resolved_at.unwrap_or(now) > window_start)
        .count();
    Ok(Json(DailyView {
        uptime: summaries::since(&state.db, id, now - Duration::days(days))
            .await?
            .uptime(),
        incident_count: u32::try_from(in_range).unwrap_or(u32::MAX),
        incident_seconds: day_list.iter().map(|d| d.incident_seconds).sum(),
        days: day_list,
        first_checked_at: summaries::first_at(&state.db, id).await?,
    }))
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct DeleteImpact {
    pub checks: u64,
    pub incidents: u64,
    pub status_pages: u64,
    /// The first page showing the monitor (lowest id, as on 06-2): where 04-2's
    /// [상태 페이지에 공지 올리기] posts. None when no page shows it.
    pub status_page_id: Option<i32>,
}

/// SCR-04-6: what deleting the monitor removes with it.
#[vespera::route(get, path = "/{id}/impact", tags = ["monitors"], error_status = [404])]
pub async fn impact(State(state): State<AppState>, Path(id): Path<i32>) -> ApiResult<DeleteImpact> {
    monitor::Entity::find_by_id(id)
        .one(&state.db)
        .await?
        .ok_or_else(|| ApiError::not_found("감시 대상"))?;
    Ok(Json(DeleteImpact {
        checks: check_result::Entity::find()
            .filter(check_result::Column::MonitorId.eq(id))
            .count(&state.db)
            .await?,
        incidents: incident::Entity::find()
            .filter(incident::Column::MonitorId.eq(id))
            .count(&state.db)
            .await?,
        status_pages: status_page_monitor::Entity::find()
            .filter(status_page_monitor::Column::MonitorId.eq(id))
            .count(&state.db)
            .await?,
        status_page_id: status_page_monitor::Entity::find()
            .filter(status_page_monitor::Column::MonitorId.eq(id))
            .order_by_asc(status_page_monitor::Column::StatusPageId)
            .one(&state.db)
            .await?
            .map(|l| l.status_page_id),
    }))
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::TimeZone;

    fn input(kind: MonitorKind, target: Option<&str>) -> MonitorInput {
        MonitorInput {
            customer_id: 1,
            name: "x".into(),
            kind,
            target: target.map(str::to_string),
            port: None,
            interval_seconds: 60,
            timeout_seconds: 30,
            failure_threshold: 3,
            recovery_threshold: 2,
            renotify_minutes: None,
            http_method: None,
            accepted_status_codes: None,
            max_redirects: None,
            request_headers: None,
            saved_id: None,
            request_body: None,
            ignore_tls_errors: false,
            cert_expiry_alert_days: None,
            keyword: None,
            keyword_rule: None,
            keyword_case_sensitive: false,
            json_path: None,
            json_expected: None,
            json_operator: None,
            dns_record_type: None,
            dns_resolver: None,
            dns_expected: None,
            ping_count: None,
            description: None,
            tag_names: vec![],
            channel_ids: vec![],
        }
    }

    #[test]
    fn web_monitor_needs_http_url() {
        assert!(validate_input(&input(MonitorKind::Http, Some("https://devfive.kr"))).is_ok());
        assert!(validate_input(&input(MonitorKind::Http, Some("devfive.kr"))).is_err());
        assert!(validate_input(&input(MonitorKind::Json, None)).is_err());
    }

    #[test]
    fn keyword_only_for_web_monitors() {
        let mut web = input(MonitorKind::Http, Some("https://a.b"));
        web.keyword = Some("  정상  ".into());
        assert!(validate_input(&web).is_ok());
        assert_eq!(keyword_of(&web).as_deref(), Some("정상"));
        let spec = CheckSpec::from(&web);
        assert_eq!(spec.keyword_rule, Some(KeywordRule::Present));
        let mut json = input(MonitorKind::Json, Some("https://a.b"));
        json.keyword = Some("x".into());
        assert!(validate_input(&json).is_err());
        let mut ping = input(MonitorKind::Ping, Some("10.0.0.1"));
        ping.keyword = Some("x".into());
        assert_eq!(keyword_of(&ping), None);
    }

    #[test]
    fn timeout_must_be_shorter_than_interval() {
        let mut i = input(MonitorKind::Http, Some("https://a.b"));
        i.timeout_seconds = 60;
        assert!(validate_input(&i).is_err());
        i.interval_seconds = 86_400;
        i.timeout_seconds = 301;
        assert!(validate_input(&i).is_err());
        i.timeout_seconds = 300;
        assert!(validate_input(&i).is_ok());
        i.interval_seconds = 86_401;
        assert!(validate_input(&i).is_err());
    }

    #[test]
    fn a_batch_job_waits_up_to_30_days_plus_a_day_of_grace() {
        let mut job = input(MonitorKind::Heartbeat, None);
        job.interval_seconds = 2_592_000;
        job.timeout_seconds = 86_400;
        assert!(validate_input(&job).is_ok());
        // Grace may be longer than the interval (a job every minute, a day of slack).
        job.interval_seconds = 60;
        assert!(validate_input(&job).is_ok());
        job.interval_seconds = 30;
        assert_eq!(
            validate_input(&job).unwrap_err().message,
            "예상 주기는 1분에서 30일 사이로 고릅니다"
        );
        job.interval_seconds = 3600;
        job.timeout_seconds = 30;
        assert!(validate_input(&job).is_err());
    }

    #[test]
    fn renotify_and_cert_days_use_fixed_choices() {
        let mut i = input(MonitorKind::Http, Some("https://a.b"));
        i.renotify_minutes = Some(15);
        assert!(validate_input(&i).is_err());
        i.renotify_minutes = Some(30);
        i.cert_expiry_alert_days = Some(vec![30, 0]);
        assert!(validate_input(&i).is_err());
        i.cert_expiry_alert_days = Some(vec![30, 7]);
        assert!(validate_input(&i).is_ok());
    }

    #[test]
    fn port_dns_and_heartbeat_rules() {
        let mut p = input(MonitorKind::Port, Some("db.local"));
        assert!(validate_input(&p).is_err());
        p.port = Some(5432);
        assert!(validate_input(&p).is_ok());
        let mut d = input(MonitorKind::Dns, Some("devfive.kr"));
        d.dns_resolver = Some("not-an-ip".into());
        assert!(validate_input(&d).is_err());
        d.dns_resolver = Some("1.1.1.1".into());
        assert!(validate_input(&d).is_ok());
        let mut job = input(MonitorKind::Heartbeat, None);
        job.timeout_seconds = 300;
        assert!(validate_input(&job).is_ok());
    }

    /// A monitor in 장애 since an hour ago, on one of 1 + `others` monitors in 장애.
    async fn down(state: &AppState) -> monitor::Model {
        let m = crate::services::summaries::testing::monitor(&state.db).await;
        let mut am = m.into_active_model();
        am.status = Set(MonitorStatus::Down);
        am.consecutive_failures = Set(9);
        let m = am.update(&state.db).await.unwrap();
        incident::ActiveModel {
            monitor_id: Set(m.id),
            started_at: Set((Utc::now() - Duration::hours(1)).fixed_offset()),
            ..Default::default()
        }
        .insert(&state.db)
        .await
        .unwrap();
        m
    }

    /// 값 바뀜 (FR-014): the record has both values; an edit that asks for something else begins
    /// anew, any other keeps the last answer.
    #[rstest::rstest]
    #[case::another_name("example.org", true)]
    #[case::the_same("example.com", false)]
    #[tokio::test]
    async fn a_dns_answer_is_forgotten_with_its_question(
        #[case] target: &str,
        #[case] forgotten: bool,
    ) {
        let state = crate::services::summaries::testing::state().await;
        let m = crate::services::summaries::testing::monitor(&state.db).await;
        let id = m.id;
        let mut asked = input(MonitorKind::Dns, Some("example.com"));
        asked.customer_id = m.customer_id;
        let mut am = m.into_active_model();
        am.kind = Set(MonitorKind::Dns);
        am.target = Set(Some("example.com".to_string()));
        am.dns_answers = Set(Some(serde_json::json!(["203.0.113.10"])));
        am.update(&state.db).await.unwrap();
        check_result::ActiveModel {
            monitor_id: Set(id),
            checked_at: Set(Utc::now().fixed_offset()),
            ok: Set(true),
            summary: Set(Some("203.0.113.10, 203.0.113.8".to_string())),
            value_change: Set(Some("203.0.113.7 → 203.0.113.10".to_string())),
            ..Default::default()
        }
        .insert(&state.db)
        .await
        .unwrap();
        let asks = HistoryQuery {
            page: None,
            failed_only: None,
            page_size: None,
            before: None,
        };
        let Json(told) = history(State(state.clone()), Path(id), Query(asks))
            .await
            .unwrap();
        assert_eq!(told.items[0].text, "203.0.113.10, 203.0.113.8");
        assert_eq!(
            told.items[0].value_change.as_deref(),
            Some("203.0.113.7 → 203.0.113.10")
        );

        asked.target = Some(target.to_string());
        let _ = update(State(state.clone()), Path(id), Validated(Json(asked)))
            .await
            .unwrap();
        let now = monitor::Entity::find_by_id(id)
            .one(&state.db)
            .await
            .unwrap()
            .unwrap();
        assert_eq!(now.dns_answers.is_none(), forgotten);
    }

    #[tokio::test]
    async fn a_pause_closes_the_outage_and_says_so_once() {
        let state = crate::services::summaries::testing::state().await;
        let m = down(&state).await;
        assert_eq!(
            set_paused(&state, m.id, true, "바꾼 사람: admin".to_string())
                .await
                .unwrap(),
            Some(1)
        );
        let i = incident::Entity::find()
            .one(&state.db)
            .await
            .unwrap()
            .unwrap();
        assert_eq!(i.closed_by_pause, Some(true));
        let lasted = i.resolved_at.unwrap() - i.started_at;
        assert_eq!(lasted.num_minutes(), 60);
        // Pressed again (another tab): nothing changes, nothing is written down twice.
        assert_eq!(
            set_paused(&state, m.id, true, "바꾼 사람: admin".to_string())
                .await
                .unwrap(),
            None
        );
        // On again: 확인 중, counted from the first; the closed outage stays closed.
        assert_eq!(
            set_paused(&state, m.id, false, "바꾼 사람: admin".to_string())
                .await
                .unwrap(),
            Some(0)
        );
        let on = monitor::Entity::find_by_id(m.id)
            .one(&state.db)
            .await
            .unwrap()
            .unwrap();
        assert_eq!(
            (on.status, on.consecutive_failures),
            (MonitorStatus::Pending, 0)
        );
        assert_eq!(
            incident::Entity::find().one(&state.db).await.unwrap(),
            Some(i)
        );
        let kinds: Vec<_> = monitor_event::Entity::find()
            .order_by_asc(monitor_event::Column::Id)
            .all(&state.db)
            .await
            .unwrap()
            .into_iter()
            .map(|e| e.kind)
            .collect();
        // No 회복: nobody knows whether it did.
        assert_eq!(kinds, [MonitorEventKind::Paused, MonitorEventKind::Resumed]);
        assert!(
            set_paused(&state, 999, true, "바꾼 사람: admin".to_string())
                .await
                .is_err()
        );
    }

    /// Paused before or during a 점검, and resumed while that goes on.
    #[tokio::test]
    async fn resumed_during_a_maintenance_it_is_in_maintenance() {
        use crate::models::{maintenance as schedule, maintenance_monitor};
        let state = crate::services::summaries::testing::state().await;
        let m = crate::services::summaries::testing::monitor(&state.db).await;
        let now = Utc::now();
        let planned = schedule::ActiveModel {
            customer_id: Set(m.customer_id),
            title: Set("서버 점검".to_string()),
            timezone: Set("Asia/Seoul".to_string()),
            starts_at: Set(Some(now.fixed_offset())),
            ends_at: Set(Some((now + Duration::hours(1)).fixed_offset())),
            created_at: Set(now.fixed_offset()),
            ..Default::default()
        }
        .insert(&state.db)
        .await
        .unwrap();
        maintenance_monitor::ActiveModel {
            maintenance_id: Set(planned.id),
            monitor_id: Set(m.id),
        }
        .insert(&state.db)
        .await
        .unwrap();
        set_paused(&state, m.id, true, "바꾼 사람: admin".to_string())
            .await
            .unwrap();
        maintenance::step(&state.db, now).await.unwrap();
        for (until, expected) in [
            (now, MonitorStatus::Maintenance),
            (now + Duration::hours(1), MonitorStatus::Pending),
        ] {
            maintenance::step(&state.db, until).await.unwrap();
            set_paused(&state, m.id, true, "바꾼 사람: admin".to_string())
                .await
                .unwrap();
            set_paused(&state, m.id, false, "바꾼 사람: admin".to_string())
                .await
                .unwrap();
            let on = monitor::Entity::find_by_id(m.id)
                .one(&state.db)
                .await
                .unwrap()
                .unwrap();
            assert_eq!(on.status, expected);
        }
    }

    #[test]
    fn hourly_buckets_average_latency_and_ratio() {
        let t = |m: u32| Utc.with_ymd_and_hms(2026, 12, 21, 10, m, 0).unwrap();
        let next = Utc.with_ymd_and_hms(2026, 12, 21, 11, 5, 0).unwrap();
        let rows = vec![
            (t(0), true, Some(100)),
            (t(30), false, None),
            (t(59), true, Some(300)),
            (next, true, Some(50)),
        ];
        let b = bucket_hourly(&rows);
        assert_eq!(b.len(), 2);
        assert_eq!(b[0].count, 3);
        assert!((b[0].ok_ratio - 2.0 / 3.0).abs() < 1e-9);
        assert_eq!(b[0].latency_ms, Some(200));
        assert_eq!(b[1].latency_ms, Some(50));
    }
}
