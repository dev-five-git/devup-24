//! Incident history and detail with delivery records (SCR-06).

use std::collections::HashMap;

use chrono::{DateTime, Duration, Utc};
use garde::Validate;
use sea_orm::{
    ActiveModelTrait, ColumnTrait, Condition, EntityTrait, IntoActiveModel, QueryFilter,
    QueryOrder, QuerySelect, Set,
};
use serde::{Deserialize, Serialize};
use vespera::Schema;
use vespera::Validated;
use vespera::axum::Json;
use vespera::axum::extract::{Path, Query, State};

use crate::engine::check::beside_change;
use crate::error::{ApiError, ApiResult};
use crate::models::monitor_event::{self, MonitorEventKind};
use crate::models::notification_channel;
use crate::models::notification_log::{self, NotificationEvent};
use crate::models::{check_result, incident, monitor, status_notice, status_page_monitor};
use crate::notify::kind::ChannelKind;
use crate::notify::{FINAL_ATTEMPT, retry_offsets};
use crate::utils::AppState;

#[derive(Debug, Clone, Deserialize, Serialize, Schema, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum IncidentState {
    Open,
    Resolved,
    All,
}

#[derive(Debug, Deserialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct IncidentQuery {
    pub customer_id: Option<i32>,
    pub monitor_id: Option<i32>,
    /// Look back this many days (1 to 365, default 30).
    pub days: Option<i64>,
    /// Start of the period instead of days, e.g. local midnight for 오늘 (SCR-06 기간).
    pub since: Option<DateTime<Utc>>,
    pub state: Option<IncidentState>,
    /// Pages of /api/v1: so many at once, by falling id, 진행 중 among the others. The screens ask
    /// without, and get the 진행 중 first and up to 500 of each.
    pub limit: Option<u64>,
    /// With limit: only those of a smaller id.
    pub before: Option<i64>,
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct IncidentItem {
    pub id: i32,
    pub monitor_id: i32,
    pub monitor_name: String,
    pub started_at: DateTime<Utc>,
    pub resolved_at: Option<DateTime<Utc>>,
    /// 감시 중지로 종료: the monitor was paused at resolved_at; it may not have recovered.
    pub closed_by_pause: bool,
    /// 점검 시작으로 종료 (FR-037): a 점검 began then.
    pub closed_by_maintenance: bool,
    pub duration_seconds: i64,
    pub cause: Option<String>,
    pub note: Option<String>,
    /// 보낸 알림: every delivery attempt recorded for the incident (SCR-06 "4건").
    pub alerts_sent: i64,
}

fn item(i: incident::Model, name: String, alerts_sent: i64) -> IncidentItem {
    let started = i.started_at.with_timezone(&Utc);
    let resolved = i.resolved_at.map(|t| t.with_timezone(&Utc));
    IncidentItem {
        duration_seconds: (resolved.unwrap_or_else(Utc::now) - started)
            .num_seconds()
            .max(0),
        id: i.id,
        monitor_id: i.monitor_id,
        monitor_name: name,
        started_at: started,
        resolved_at: resolved,
        closed_by_pause: i.closed_by_pause == Some(true),
        closed_by_maintenance: i.closed_by_maintenance == Some(true),
        cause: i.cause,
        note: i.note,
        alerts_sent,
    }
}

/// Delivery attempts per incident.
async fn alert_counts(
    db: &sea_orm::DatabaseConnection,
    ids: Vec<i32>,
) -> Result<HashMap<i32, i64>, sea_orm::DbErr> {
    if ids.is_empty() {
        return Ok(HashMap::new());
    }
    let rows: Vec<(Option<i32>, i64)> = notification_log::Entity::find()
        .select_only()
        .column(notification_log::Column::IncidentId)
        .column_as(notification_log::Column::Id.count(), "n")
        .filter(notification_log::Column::IncidentId.is_in(ids))
        .group_by(notification_log::Column::IncidentId)
        .into_tuple()
        .all(db)
        .await?;
    Ok(rows
        .into_iter()
        .filter_map(|(id, n)| id.map(|id| (id, n)))
        .collect())
}

#[vespera::route(get, tags = ["incidents"])]
pub async fn list(
    State(state): State<AppState>,
    Query(q): Query<IncidentQuery>,
) -> ApiResult<Vec<IncidentItem>> {
    let mut mq = monitor::Entity::find();
    if let Some(c) = q.customer_id {
        mq = mq.filter(monitor::Column::CustomerId.eq(c));
    }
    if let Some(m) = q.monitor_id {
        mq = mq.filter(monitor::Column::Id.eq(m));
    }
    let names: HashMap<i32, String> = mq
        .all(&state.db)
        .await?
        .into_iter()
        .map(|m| (m.id, m.name))
        .collect();
    if names.is_empty() {
        return Ok(Json(vec![]));
    }
    let since = q
        .since
        .unwrap_or_else(|| Utc::now() - Duration::days(q.days.unwrap_or(30).clamp(1, 365)));
    let ids: Vec<i32> = names.keys().copied().collect();
    let state_filter = q.state.unwrap_or(IncidentState::All);
    if let Some(limit) = q.limit {
        let ended = Condition::all()
            .add(incident::Column::ResolvedAt.is_not_null())
            .add(incident::Column::StartedAt.gte(since.fixed_offset()));
        let going = Condition::all().add(incident::Column::ResolvedAt.is_null());
        let rows = incident::Entity::find()
            .filter(incident::Column::MonitorId.is_in(ids))
            .filter(match state_filter {
                IncidentState::Open => going,
                IncidentState::Resolved => ended,
                IncidentState::All => Condition::any().add(going).add(ended),
            })
            .filter(incident::Column::Id.lt(q.before.unwrap_or(i64::MAX)))
            .order_by_desc(incident::Column::Id)
            .limit(limit)
            .all(&state.db)
            .await?;
        return Ok(Json(told(&state.db, rows, &names).await?));
    }
    // 진행 중 comes first whatever the period (명세 11:14783); the period narrows the ended ones.
    let open = if state_filter == IncidentState::Resolved {
        vec![]
    } else {
        incident::Entity::find()
            .filter(incident::Column::MonitorId.is_in(ids.clone()))
            .filter(incident::Column::ResolvedAt.is_null())
            .order_by_desc(incident::Column::StartedAt)
            .limit(500)
            .all(&state.db)
            .await?
    };
    let resolved = if state_filter == IncidentState::Open {
        vec![]
    } else {
        incident::Entity::find()
            .filter(incident::Column::MonitorId.is_in(ids))
            .filter(incident::Column::ResolvedAt.is_not_null())
            .filter(incident::Column::StartedAt.gte(since.fixed_offset()))
            .order_by_desc(incident::Column::StartedAt)
            .limit(500)
            .all(&state.db)
            .await?
    };
    let rows = open.into_iter().chain(resolved).collect();
    Ok(Json(told(&state.db, rows, &names).await?))
}

async fn told(
    db: &sea_orm::DatabaseConnection,
    rows: Vec<incident::Model>,
    names: &HashMap<i32, String>,
) -> Result<Vec<IncidentItem>, sea_orm::DbErr> {
    let counts = alert_counts(db, rows.iter().map(|i| i.id).collect()).await?;
    Ok(rows
        .into_iter()
        .map(|i| {
            let name = names.get(&i.monitor_id).cloned().unwrap_or_default();
            let sent = counts.get(&i.id).copied().unwrap_or(0);
            item(i, name, sent)
        })
        .collect())
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct DeliveryItem {
    pub channel_name: Option<String>,
    pub channel_kind: Option<ChannelKind>,
    pub event: NotificationEvent,
    pub success: bool,
    /// Raw detail, kept for 상세 확인 기록 only.
    pub error: Option<String>,
    /// What the screen shows for a failed send: 응답 없음 (시간 초과), 응답 코드 500….
    pub reason: Option<String>,
    /// 1 for the first send, 2 and 3 for 다시 보내기.
    pub attempt: i16,
    /// A failed send that is sent again: seconds until the next try, the wait the sender
    /// really uses (60 → 1분 뒤 다시 보냄).
    pub retry_in_seconds: Option<i64>,
    /// The last try failed too: 다시 보내기 2번 모두 실패.
    pub gave_up: bool,
    pub sent_at: DateTime<Utc>,
}

/// Short Korean wording for a failed send (the same words as 알림 채널 최근 발송).
pub fn delivery_reason(error: &str) -> String {
    crate::notify::failure::describe(error).reason
}

/// Seconds until the try after a failed `attempt` (1 → 60, 2 → 300); none after the last.
pub fn retry_gap(attempt: i16, gaps: [u64; 2]) -> Option<i64> {
    let gap = match attempt {
        1 => gaps[0],
        2 => gaps[1],
        _ => return None,
    };
    Some(i64::try_from(gap).unwrap_or(i64::MAX))
}

/// Where a check sits in the outage (SCR-06-2 확인 기록).
#[derive(Debug, Clone, Serialize, Schema, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum CheckPhase {
    /// A failure before the outage: 확인 중 step/of.
    Confirming,
    /// The failure that opened the outage: → 장애 시작.
    Started,
    /// A success while recovering: 회복 확인 step/of.
    Recovering,
    /// The success that closed it: 회복 확인 step/of → 회복.
    Recovered,
}

#[derive(Debug, Clone, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct IncidentCheck {
    pub checked_at: DateTime<Utc>,
    pub ok: bool,
    pub latency_ms: Option<i32>,
    /// 응답 코드 200, 시간 초과 30초….
    pub text: String,
    pub phase: Option<CheckPhase>,
    pub step: Option<i32>,
    pub of: Option<i32>,
    /// Set on a row standing for checks left out of a long outage: how many.
    pub skipped: Option<i64>,
    /// The first 200 characters of what was received, when its text or JSON value was not as
    /// expected. To be shown as text, never as HTML.
    pub received: Option<String>,
    /// DNS: '203.0.113.7 → 203.0.113.10' when the answer is not the one before.
    pub value_change: Option<String>,
}

/// Checks kept on each side of a long outage; the rest becomes one 생략 row.
const KEEP_EACH_SIDE: usize = 6;

/// The checks around an incident with their phase: the last success before it, the failures
/// that confirmed it, and the successes that closed it. A long outage keeps its first and last
/// rows and says how many lie between.
pub fn incident_checks(
    rows: &[check_result::Model],
    started_at: DateTime<Utc>,
    failure_threshold: i32,
    recovery_threshold: i32,
) -> Vec<IncidentCheck> {
    let text = |r: &check_result::Model| {
        r.summary
            .clone()
            .or_else(|| r.message.clone())
            .unwrap_or_else(|| {
                if r.ok {
                    "-".to_string()
                } else {
                    crate::engine::check::FAILED.to_string()
                }
            })
    };
    let mut out: Vec<IncidentCheck> = Vec::new();
    let mut failures = 0;
    let mut successes = 0;
    let mut open = false;
    for r in rows {
        let at = r.checked_at.with_timezone(&Utc);
        let (phase, step, of) = if !open {
            if r.ok {
                failures = 0;
                (None, None, None)
            } else {
                failures += 1;
                if at >= started_at {
                    open = true;
                    (Some(CheckPhase::Started), None, None)
                } else {
                    (
                        Some(CheckPhase::Confirming),
                        Some(failures),
                        Some(failure_threshold),
                    )
                }
            }
        } else if r.ok {
            successes += 1;
            let phase = if r.status.as_deref() == Some("up") {
                CheckPhase::Recovered
            } else {
                CheckPhase::Recovering
            };
            (Some(phase), Some(successes), Some(recovery_threshold))
        } else {
            successes = 0;
            (None, None, None)
        };
        out.push(IncidentCheck {
            checked_at: at,
            ok: r.ok,
            latency_ms: r.latency_ms,
            text: beside_change(text(r), r.ok, r.value_change.as_deref()),
            phase,
            step,
            of,
            skipped: None,
            received: r.received.clone(),
            value_change: r.value_change.clone(),
        });
    }
    if out.len() <= KEEP_EACH_SIDE * 2 + 1 {
        return out;
    }
    let tail = out.split_off(out.len() - KEEP_EACH_SIDE);
    let middle = out.split_off(KEEP_EACH_SIDE);
    let first = &middle[0];
    out.push(IncidentCheck {
        checked_at: first.checked_at,
        ok: false,
        latency_ms: None,
        text: String::new(),
        phase: None,
        step: None,
        of: None,
        skipped: i64::try_from(middle.len()).ok(),
        received: None,
        value_change: None,
    });
    out.extend(tail);
    out
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct IncidentDetail {
    pub incident: IncidentItem,
    /// 확인 기록 (SCR-06-2): from the last success before the outage to the one that ended it.
    pub checks: Vec<IncidentCheck>,
    /// The first status page that shows the monitor, for [공지 올리기]; none hides the button.
    pub status_page_id: Option<i32>,
    /// The notice posted for this outage, for [상태 페이지 공지 보기] (08-5).
    pub notice: Option<NoticeLink>,
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct NoticeLink {
    pub status_page_id: i32,
    pub notice_id: i32,
}

/// The checks from the last success before `started` to `until` (oldest first), but not from
/// before a pause: those failures are of the outage it closed, and the count began again.
async fn checks_around(
    db: &sea_orm::DatabaseConnection,
    monitor_id: i32,
    started: DateTime<Utc>,
    until: Option<DateTime<Utc>>,
) -> Result<Vec<check_result::Model>, sea_orm::DbErr> {
    let of_monitor =
        || check_result::Entity::find().filter(check_result::Column::MonitorId.eq(monitor_id));
    let last_ok = of_monitor()
        .filter(check_result::Column::Ok.eq(true))
        .filter(check_result::Column::CheckedAt.lt(started.fixed_offset()))
        .order_by_desc(check_result::Column::CheckedAt)
        .one(db)
        .await?;
    let paused = monitor_event::Entity::find()
        .filter(monitor_event::Column::MonitorId.eq(monitor_id))
        .filter(monitor_event::Column::Kind.eq(MonitorEventKind::Paused))
        .filter(monitor_event::Column::OccurredAt.lt(started.fixed_offset()))
        .order_by_desc(monitor_event::Column::OccurredAt)
        .one(db)
        .await?;
    let from = last_ok
        .map_or(started - Duration::hours(1), |r| {
            r.checked_at.with_timezone(&Utc)
        })
        .max(paused.map_or(DateTime::<Utc>::MIN_UTC, |e| {
            e.occurred_at.with_timezone(&Utc)
        }));
    let mut q = of_monitor().filter(check_result::Column::CheckedAt.gte(from.fixed_offset()));
    if let Some(end) = until {
        q = q.filter(check_result::Column::CheckedAt.lte(end.fixed_offset()));
    }
    q.order_by_asc(check_result::Column::CheckedAt)
        .order_by_asc(check_result::Column::Id)
        .limit(5000)
        .all(db)
        .await
}

async fn find(state: &AppState, id: i32) -> Result<incident::Model, ApiError> {
    incident::Entity::find_by_id(id)
        .one(&state.db)
        .await?
        .ok_or_else(|| ApiError::not_found("장애"))
}

async fn load(state: &AppState, id: i32) -> Result<IncidentDetail, ApiError> {
    let i = find(state, id).await?;
    let m = monitor::Entity::find_by_id(i.monitor_id)
        .one(&state.db)
        .await?;
    let started = i.started_at.with_timezone(&Utc);
    let resolved = i.resolved_at.map(|t| t.with_timezone(&Utc));
    let rows = checks_around(&state.db, i.monitor_id, started, resolved).await?;
    let checks = incident_checks(
        &rows,
        started,
        m.as_ref().map_or(1, |m| m.failure_threshold),
        m.as_ref().map_or(1, |m| m.recovery_threshold),
    );
    let name = m.map(|m| m.name).unwrap_or_default();
    let status_page_id = status_page_monitor::Entity::find()
        .filter(status_page_monitor::Column::MonitorId.eq(i.monitor_id))
        .order_by_asc(status_page_monitor::Column::StatusPageId)
        .one(&state.db)
        .await?
        .map(|l| l.status_page_id);
    let notice = status_notice::Entity::find()
        .filter(status_notice::Column::IncidentId.eq(id))
        .order_by_desc(status_notice::Column::CreatedAt)
        .one(&state.db)
        .await?
        .map(|n| NoticeLink {
            status_page_id: n.status_page_id,
            notice_id: n.id,
        });
    let sent = alert_counts(&state.db, vec![id])
        .await?
        .get(&id)
        .copied()
        .unwrap_or(0);
    Ok(IncidentDetail {
        incident: item(i, name, sent),
        checks,
        status_page_id,
        notice,
    })
}

/// 보낸 알림 of one incident, oldest first (SCR-06-2); loaded on its own so a failure here
/// leaves the rest of the page (06-4).
async fn deliveries_of(state: &AppState, id: i32) -> Result<Vec<DeliveryItem>, ApiError> {
    find(state, id).await?;
    let logs = notification_log::Entity::find()
        .filter(notification_log::Column::IncidentId.eq(id))
        .order_by_asc(notification_log::Column::SentAt)
        .all(&state.db)
        .await?;
    let channel_ids: Vec<i32> = logs.iter().filter_map(|l| l.channel_id).collect();
    let channels: HashMap<i32, notification_channel::Model> = if channel_ids.is_empty() {
        HashMap::new()
    } else {
        notification_channel::Entity::find()
            .filter(notification_channel::Column::Id.is_in(channel_ids))
            .all(&state.db)
            .await?
            .into_iter()
            .map(|c| (c.id, c))
            .collect()
    };
    let offsets = retry_offsets();
    Ok(logs
        .into_iter()
        .map(|l| {
            let ch = l.channel_id.and_then(|c| channels.get(&c));
            let attempt = l.attempt.unwrap_or(1);
            DeliveryItem {
                channel_name: ch.map(|c| c.name.clone()),
                channel_kind: ch.map(ChannelKind::of),
                event: l.event,
                success: l.success,
                reason: (!l.success)
                    .then(|| delivery_reason(l.error.as_deref().unwrap_or_default())),
                error: l.error,
                attempt,
                retry_in_seconds: if l.success {
                    None
                } else {
                    retry_gap(attempt, offsets)
                },
                gave_up: !l.success && attempt >= FINAL_ATTEMPT,
                sent_at: l.sent_at.with_timezone(&Utc),
            }
        })
        .collect())
}

/// SCR-06-2 보낸 알림.
#[vespera::route(get, path = "/{id}/deliveries", tags = ["incidents"], error_status = [404])]
pub async fn deliveries(
    State(state): State<AppState>,
    Path(id): Path<i32>,
) -> ApiResult<Vec<DeliveryItem>> {
    Ok(Json(deliveries_of(&state, id).await?))
}

#[vespera::route(get, path = "/{id}", tags = ["incidents"], error_status = [404])]
pub async fn get_one(
    State(state): State<AppState>,
    Path(id): Path<i32>,
) -> ApiResult<IncidentDetail> {
    Ok(Json(load(&state, id).await?))
}

#[derive(Debug, Deserialize, Schema, Validate)]
#[serde(rename_all = "camelCase")]
pub struct NoteInput {
    /// 메모: 1,000자까지 (SCR-06-2).
    #[garde(length(chars, max = 1000))]
    pub note: Option<String>,
}

/// SCR-06-2 메모.
#[vespera::route(put, path = "/{id}/note", tags = ["incidents"], error_status = [404, 422])]
pub async fn note(
    State(state): State<AppState>,
    Path(id): Path<i32>,
    Validated(Json(input)): Validated<Json<NoteInput>>,
) -> ApiResult<IncidentDetail> {
    let mut am = find(&state, id).await?.into_active_model();
    am.note = Set(input
        .note
        .map(|n| n.trim().to_string())
        .filter(|n| !n.is_empty()));
    am.updated_at = Set(Some(Utc::now().fixed_offset()));
    am.update(&state.db).await?;
    Ok(Json(load(&state, id).await?))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn row(minute: i64, ok: bool, status: &str, summary: &str) -> check_result::Model {
        let base = DateTime::parse_from_rfc3339("2026-11-06T02:15:00Z").unwrap();
        check_result::Model {
            id: minute,
            monitor_id: 1,
            checked_at: base + Duration::minutes(minute),
            ok,
            latency_ms: ok.then_some(400),
            status_code: None,
            message: None,
            in_maintenance: false,
            status: Some(status.to_string()),
            summary: Some(summary.to_string()),
            note: None,
            duration_seconds: None,
            received: None,
            value_change: None,
        }
    }

    /// What came and what changed go with the check into the record of the outage.
    #[test]
    fn a_check_keeps_what_came_and_what_changed() {
        let rows = [
            check_result::Model {
                received: Some("<h1>점검 중</h1>".to_string()),
                ..row(0, false, "down", "글자 없음")
            },
            check_result::Model {
                value_change: Some("a → b".to_string()),
                ..row(1, false, "down", "값이 다름 · 실제 b")
            },
        ];
        let started = rows[0].checked_at.with_timezone(&Utc);
        let told = incident_checks(&rows, started, 1, 1);
        assert_eq!(told[0].received.as_deref(), Some("<h1>점검 중</h1>"));
        assert_eq!(told[0].value_change, None);
        assert_eq!(told[1].text, "값이 다름");
        assert_eq!(told[1].value_change.as_deref(), Some("a → b"));
    }

    /// Minutes before the outage: the checks (ok or not) and the last pause.
    #[rstest::rstest]
    #[case::after_a_success(&[(9, false), (5, true), (1, false)], None, &[5, 1, 0])]
    #[case::never_ok(&[(70, false), (9, false), (1, false)], None, &[9, 1, 0])]
    // What failed before the pause is the record of the outage it closed.
    #[case::after_a_pause(&[(9, false), (5, false), (1, false)], Some(3), &[1, 0])]
    #[case::ok_since_the_pause(&[(9, false), (2, true), (1, false)], Some(3), &[2, 1, 0])]
    #[tokio::test]
    async fn the_record_begins_after_the_last_success_or_pause(
        #[case] checks: &[(i64, bool)],
        #[case] paused: Option<i64>,
        #[case] shown: &[i64],
    ) {
        use crate::services::summaries::testing;
        let db = testing::db().await;
        let m = testing::monitor(&db).await;
        let start = Utc::now();
        let ago = |minutes| start - Duration::minutes(minutes);
        for (minutes, ok) in checks.iter().chain(&[(0, false)]) {
            testing::check(&db, m.id, ago(*minutes), ok.then_some(120), false).await;
        }
        if let Some(minutes) = paused {
            monitor_event::ActiveModel {
                customer_id: Set(m.customer_id),
                monitor_id: Set(m.id),
                kind: Set(MonitorEventKind::Paused),
                occurred_at: Set(ago(minutes).fixed_offset()),
                ..Default::default()
            }
            .insert(&db)
            .await
            .unwrap();
        }
        let rows = checks_around(&db, m.id, start, None).await.unwrap();
        let minutes: Vec<i64> = rows
            .iter()
            .map(|r| (start - r.checked_at.with_timezone(&Utc)).num_minutes())
            .collect();
        assert_eq!(minutes, shown);
    }

    #[test]
    fn checks_read_like_06_2() {
        let rows = [
            row(0, true, "up", "응답 코드 200"),
            row(1, false, "up", "시간 초과 30초"),
            row(2, false, "up", "시간 초과 30초"),
            row(3, false, "down", "시간 초과 30초"),
            row(4, false, "down", "시간 초과 30초"),
            row(5, true, "down", "응답 코드 200"),
            row(6, false, "down", "응답 코드 503"),
            row(7, true, "down", "응답 코드 200"),
            row(8, true, "up", "응답 코드 200"),
        ];
        let started = rows[3].checked_at.with_timezone(&Utc);
        let checks = incident_checks(&rows, started, 3, 2);
        let phases: Vec<_> = checks
            .iter()
            .map(|c| (c.phase.clone(), c.step, c.of))
            .collect();
        assert_eq!(
            phases,
            vec![
                (None, None, None),
                (Some(CheckPhase::Confirming), Some(1), Some(3)),
                (Some(CheckPhase::Confirming), Some(2), Some(3)),
                (Some(CheckPhase::Started), None, None),
                (None, None, None),
                (Some(CheckPhase::Recovering), Some(1), Some(2)),
                // A failure while recovering starts the count again.
                (None, None, None),
                (Some(CheckPhase::Recovering), Some(1), Some(2)),
                (Some(CheckPhase::Recovered), Some(2), Some(2)),
            ]
        );
        assert_eq!(checks[0].text, "응답 코드 200");
        assert_eq!(checks[0].latency_ms, Some(400));
        assert!(checks.iter().all(|c| c.skipped.is_none()));
    }

    #[test]
    fn a_long_outage_keeps_both_ends() {
        let mut rows = vec![
            row(0, true, "up", "응답 코드 200"),
            row(1, false, "down", "연결 거부"),
        ];
        rows.extend((2..40).map(|m| row(m, false, "down", "연결 거부")));
        rows.push(row(40, true, "up", "응답 코드 200"));
        let started = rows[1].checked_at.with_timezone(&Utc);
        let checks = incident_checks(&rows, started, 1, 1);
        assert_eq!(checks.len(), KEEP_EACH_SIDE * 2 + 1);
        let gap = &checks[KEEP_EACH_SIDE];
        assert_eq!(gap.skipped, Some(41 - 2 * 6));
        assert_eq!(gap.checked_at, rows[6].checked_at.with_timezone(&Utc));
        assert_eq!(checks[1].phase, Some(CheckPhase::Started));
        assert_eq!(checks.last().unwrap().phase, Some(CheckPhase::Recovered));
        // Missing wording falls back to 접속 실패 / -.
        let mut bare = row(0, false, "down", "");
        bare.summary = None;
        let mut ok = row(1, true, "up", "");
        ok.summary = None;
        let plain = incident_checks(&[bare, ok], started, 1, 1);
        assert_eq!(plain[0].text, "접속 실패");
        assert_eq!(plain[1].text, "-");
    }

    #[test]
    fn delivery_failures_read_in_korean() {
        assert_eq!(
            delivery_reason("발송 실패: error sending request: operation timed out"),
            "응답 없음 (시간 초과)"
        );
        assert_eq!(delivery_reason("발송 실패: 응답 코드 500"), "응답 코드 500");
        assert_eq!(
            delivery_reason("발송 실패: tcp connect error: Connection refused (os error 61)"),
            "연결 거부"
        );
        assert_eq!(
            delivery_reason("발송 실패: dns error: failed to lookup address"),
            "주소를 찾을 수 없음"
        );
        assert_eq!(delivery_reason("SMTP 550"), "메일을 보내지 못함");
    }

    #[test]
    fn retries_wait_one_then_five_minutes() {
        assert_eq!(retry_gap(1, [60, 300]), Some(60));
        assert_eq!(retry_gap(2, [60, 300]), Some(300));
        assert_eq!(retry_gap(3, [60, 300]), None);
        // Shortened for local runs, the screen says the real wait.
        assert_eq!(retry_gap(1, [2, 5]), Some(2));
    }
}
