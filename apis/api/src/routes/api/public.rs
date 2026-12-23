//! Public status page data (SCR-09). No session; only published pages, no targets or raw errors.
//! A 비공개 page (FR-036) tells its title, logo and 아래쪽 글 only, until the password is right.

use std::collections::HashMap;

use chrono::{DateTime, Duration, FixedOffset, NaiveDate, Utc};
use garde::Validate;
use sea_orm::{
    ColumnTrait, ConnectionTrait, DatabaseConnection, EntityTrait, QueryFilter, QueryOrder,
};
use serde::{Deserialize, Serialize};
use vespera::Schema;
use vespera::Validated;
use vespera::axum::Json;
use vespera::axum::extract::{Path, Query, State};
use vespera::axum::http::{HeaderMap, HeaderValue, StatusCode, header};
use vespera::axum::response::{IntoResponse, Response};

use base64::Engine;
use base64::engine::general_purpose::STANDARD;

use crate::auth;
use crate::error::{ApiError, ApiResult};
use crate::models::monitor::{self, MonitorStatus};
use crate::models::status_notice::NoticeState;
use crate::models::{
    incident, maintenance, maintenance_page, maintenance_turn, status_page, status_page_monitor,
    uploaded_file,
};
use crate::routes::api::status_pages::{NoticeItem, NoticeUpdateItem, notices_for};
use crate::services::day_counts::DayCounts;
use crate::services::page_domain::{self, DomainAnswer};
use crate::services::page_door::{Block, BlockKind};
use crate::services::stats::{Span, outages_on};
use crate::services::summaries::{Counts, DayCount};
use crate::services::{headers, maintenance as schedule, page_door, settings};
use crate::utils::AppState;

const DAYS: i64 = 90;
/// Day boundaries when the caller does not say (Asia/Seoul). The page answers with the offset
/// it used and its time zone, so a page in another zone asks again with that zone's offset.
const DEFAULT_OFFSET_MINUTES: i32 = 540;

#[derive(Debug, Deserialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct PublicQuery {
    /// UTC offset of the page's time zone in minutes for its local days, e.g. 540. Default 540.
    pub offset_minutes: Option<i32>,
}

#[derive(Debug, Clone, Serialize, Schema, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum PublicState {
    Operational,
    Degraded,
    Outage,
    Maintenance,
    /// 감시 중지: paused, or its checks are stopped (the page does not say which).
    Unwatched,
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct DayBar {
    pub date: NaiveDate,
    /// Percent with two decimals; null when there was no check that day.
    pub uptime: Option<f64>,
    /// Some checks that day ran in a maintenance window (점검 막대).
    pub maintenance: bool,
    /// Seconds of outage within the day (날짜별 표 장애 시간 "2분").
    pub incident_seconds: i64,
    /// Outages touching the day ("(14:10~14:12)").
    pub incidents: Vec<Span>,
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct PublicMonitor {
    pub name: String,
    pub group_name: Option<String>,
    pub state: PublicState,
    pub uptime90d: Option<f64>,
    /// Oldest first, 90 entries.
    pub days: Vec<DayBar>,
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct PublicNotice {
    pub id: i32,
    pub title: String,
    pub state: NoticeState,
    pub created_at: DateTime<Utc>,
    pub resolved_at: Option<DateTime<Utc>>,
    /// 영향: the page's services the outage was on, by the names shown on the page.
    pub affected: Vec<String>,
    /// Newest first.
    pub updates: Vec<NoticeUpdateItem>,
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct PublicStatusPage {
    pub title: String,
    pub description: Option<String>,
    pub logo_url: Option<String>,
    pub logo_alt: Option<String>,
    /// 아래쪽 글.
    pub footer: Option<String>,
    /// 아래쪽 표시: 'Powered by Devup24' below it.
    pub powered_by: bool,
    /// 비공개: search engines must not list it (noindex).
    pub is_private: bool,
    /// ko or en.
    pub language: String,
    /// The zone times are shown in: the page's, else the install's.
    pub timezone: String,
    /// The UTC offset in minutes the days were cut with (see offsetMinutes).
    pub offset_minutes: i32,
    pub overall: PublicState,
    pub updated_at: DateTime<Utc>,
    pub monitors: Vec<PublicMonitor>,
    /// Unresolved notices, newest first.
    pub active_notices: Vec<PublicNotice>,
    /// 지난 장애: resolved notices of the last 90 days, newest first.
    pub past_notices: Vec<PublicNotice>,
    /// 점검 중, then 예정된 점검 (FR-033), each in the order they end or begin.
    pub maintenances: Vec<PublicMaintenance>,
    /// 지난 점검: ended in the last 30 days, the latest first.
    pub past_maintenances: Vec<PastMaintenance>,
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct PublicMaintenance {
    pub title: String,
    pub description: Option<String>,
    pub starts_at: DateTime<Utc>,
    pub ends_at: DateTime<Utc>,
    /// 점검 중, not 예정.
    pub going_on: bool,
    /// Services of this page only, by their names on it. That there are others is not told: the
    /// names of internal monitors, and even their number, stay inside.
    pub targets: Vec<String>,
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct PastMaintenance {
    pub title: String,
    pub description: Option<String>,
    pub starts_at: DateTime<Utc>,
    pub planned_end: DateTime<Utc>,
    /// When it really ended: before planned_end 일찍, after it 늦게.
    pub ended_at: DateTime<Utc>,
    pub targets: Vec<String>,
}

pub fn public_state(m: &monitor::Model) -> PublicState {
    if headers::stops_checks(m) {
        return PublicState::Unwatched;
    }
    match m.status {
        MonitorStatus::Down => PublicState::Outage,
        MonitorStatus::Maintenance => PublicState::Maintenance,
        // "확인 중" has not been confirmed as an outage and sends no alert yet.
        MonitorStatus::Up | MonitorStatus::Pending => PublicState::Operational,
        MonitorStatus::Paused => PublicState::Unwatched,
    }
}

/// Of the services watched now; 감시 중지 when there are services and none of them is.
pub fn overall(states: &[PublicState]) -> PublicState {
    let count = |state| states.iter().filter(|s| **s == state).count();
    let down = count(PublicState::Outage);
    let watched = states.len() - count(PublicState::Unwatched);
    if watched == 0 && !states.is_empty() {
        PublicState::Unwatched
    } else if down > 0 && down == watched {
        PublicState::Outage
    } else if down > 0 {
        PublicState::Degraded
    } else if states.contains(&PublicState::Maintenance) {
        PublicState::Maintenance
    } else {
        PublicState::Operational
    }
}

pub fn bars(
    rows: &[DayCount],
    spans: &[Span],
    offset: FixedOffset,
    now: DateTime<Utc>,
) -> (Vec<DayBar>, Option<f64>) {
    let today = now.with_timezone(&offset).date_naive();
    let per_day: HashMap<NaiveDate, Counts> = rows.iter().map(|d| (d.date, d.counts)).collect();
    let mut all = Counts::default();
    let mut out = Vec::with_capacity(DAYS as usize);
    for back in (0..DAYS).rev() {
        let date = today - Duration::days(back);
        // Checks in maintenance do not count for or against 가용률; they mark the day 점검.
        let counts = per_day.get(&date).copied().unwrap_or_default();
        all += counts;
        let (incident_seconds, incidents) = outages_on(spans, date, offset, now);
        out.push(DayBar {
            date,
            uptime: counts.uptime(),
            maintenance: counts.maintenance > 0,
            incident_seconds,
            incidents,
        });
    }
    (out, all.uptime())
}

fn public_notice(n: NoticeItem, affected: Vec<String>) -> PublicNotice {
    PublicNotice {
        id: n.id,
        title: n.title,
        state: n.state,
        created_at: n.created_at,
        resolved_at: n.resolved_at,
        affected,
        updates: n.updates,
    }
}

/// A service's 90 days and its state, as the public page and the 08-2 preview draw them.
#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct ServiceHistory {
    pub state: PublicState,
    pub uptime90d: Option<f64>,
    /// Oldest first, 90 entries.
    pub days: Vec<DayBar>,
}

/// The offset days are cut with: the asked one within ±14 hours, else GMT+9.
pub fn day_offset(minutes: Option<i32>) -> Result<(i32, FixedOffset), ApiError> {
    let minutes = minutes.unwrap_or(DEFAULT_OFFSET_MINUTES).clamp(-840, 840);
    let offset = FixedOffset::east_opt(minutes * 60)
        .ok_or_else(|| ApiError::invalid("시간대가 맞지 않습니다"))?;
    Ok((minutes, offset))
}

/// 90 local days of each monitor: 가용률 from checks counted in SQL, outages from incidents.
pub async fn histories<C: ConnectionTrait>(
    db: &C,
    counts: &DayCounts,
    monitors: &[monitor::Model],
    offset_minutes: i32,
    offset: FixedOffset,
    now: DateTime<Utc>,
) -> Result<HashMap<i32, ServiceHistory>, ApiError> {
    let ids: Vec<i32> = monitors.iter().map(|m| m.id).collect();
    let today = now.with_timezone(&offset).date_naive();
    let since = (today - Duration::days(DAYS - 1))
        .and_hms_opt(0, 0, 0)
        .and_then(|d| d.and_local_timezone(offset).single())
        .map(|d| d.with_timezone(&Utc))
        .unwrap_or(now - Duration::days(DAYS));
    let mut by_monitor: HashMap<i32, Vec<DayCount>> = HashMap::new();
    for (mid, count) in counts.get(db, &ids, since, offset_minutes).await?.iter() {
        by_monitor.entry(*mid).or_default().push(*count);
    }
    let incidents = if ids.is_empty() {
        vec![]
    } else {
        incident::Entity::find()
            .filter(incident::Column::MonitorId.is_in(ids.clone()))
            .filter(
                sea_orm::Condition::any()
                    .add(incident::Column::ResolvedAt.is_null())
                    .add(incident::Column::ResolvedAt.gte(since.fixed_offset())),
            )
            .order_by_asc(incident::Column::StartedAt)
            .all(db)
            .await?
    };
    let mut spans: HashMap<i32, Vec<Span>> = HashMap::new();
    for i in &incidents {
        spans.entry(i.monitor_id).or_default().push(Span {
            started_at: i.started_at.with_timezone(&Utc),
            resolved_at: i.resolved_at.map(|t| t.with_timezone(&Utc)),
        });
    }
    Ok(monitors
        .iter()
        .map(|m| {
            let (days, uptime90d) = bars(
                by_monitor.get(&m.id).map(Vec::as_slice).unwrap_or(&[]),
                spans.get(&m.id).map(Vec::as_slice).unwrap_or(&[]),
                offset,
                now,
            );
            (
                m.id,
                ServiceHistory {
                    state: public_state(m),
                    uptime90d,
                    days,
                },
            )
        })
        .collect())
}

/// A page's notices: those going on, and those resolved in the last 90 days. 영향 names the
/// outage's service by its name on the page (`shown`, monitor id → name); none when not shown.
pub async fn page_notices<C: ConnectionTrait>(
    db: &C,
    page_id: i32,
    shown: &HashMap<i32, String>,
    now: DateTime<Utc>,
) -> Result<(Vec<PublicNotice>, Vec<PublicNotice>), ApiError> {
    let all = notices_for(db, page_id, None).await?;
    let incident_ids: Vec<i32> = all.iter().filter_map(|n| n.incident_id).collect();
    let incident_monitor: HashMap<i32, i32> = if incident_ids.is_empty() {
        HashMap::new()
    } else {
        incident::Entity::find()
            .filter(incident::Column::Id.is_in(incident_ids))
            .all(db)
            .await?
            .into_iter()
            .map(|i| (i.id, i.monitor_id))
            .collect()
    };
    // 영향: the services chosen for the notice (08-4) under their names on this page; a notice
    // from before that choice existed names its outage's service.
    let affected = |n: &NoticeItem| -> Vec<String> {
        let ids: Vec<i32> = if n.affected.is_empty() {
            n.incident_id
                .and_then(|i| incident_monitor.get(&i))
                .copied()
                .into_iter()
                .collect()
        } else {
            n.affected.clone()
        };
        ids.iter().filter_map(|m| shown.get(m)).cloned().collect()
    };
    let cutoff = now - Duration::days(DAYS);
    let (active, past): (Vec<_>, Vec<_>) = all.into_iter().partition(|n| n.resolved_at.is_none());
    let to_public = |n: NoticeItem| {
        let a = affected(&n);
        public_notice(n, a)
    };
    Ok((
        active.into_iter().map(to_public).collect(),
        past.into_iter()
            .filter(|n| n.resolved_at.is_some_and(|r| r >= cutoff))
            .map(to_public)
            .collect(),
    ))
}

/// The 점검 this page was chosen to tell of. `shown`: its services in their order, monitor id and
/// name on the page.
pub async fn page_maintenances<C: ConnectionTrait>(
    db: &C,
    page_id: i32,
    shown: &[(i32, String)],
    now: DateTime<Utc>,
) -> Result<(Vec<PublicMaintenance>, Vec<PastMaintenance>), ApiError> {
    let schedules: Vec<maintenance::Model> = maintenance_page::Entity::find()
        .filter(maintenance_page::Column::StatusPageId.eq(page_id))
        .find_also_related(maintenance::Entity)
        .all(db)
        .await?
        .into_iter()
        .filter_map(|(_, m)| m)
        .collect();
    let on_page = |ids: &[i32]| -> Vec<String> {
        shown
            .iter()
            .filter(|(id, _)| ids.contains(id))
            .map(|(_, name)| name.clone())
            .collect()
    };
    let turns = maintenance_turn::Entity::find()
        .filter(maintenance_turn::Column::MaintenanceId.is_in(schedules.iter().map(|m| m.id)))
        .all(db)
        .await?;
    let mut coming = Vec::new();
    for m in &schedules {
        // The same title under 점검 중 and 예정된 점검 would read as two (검수 19:42).
        if turns
            .iter()
            .any(|t| t.maintenance_id == m.id && t.ended_at.is_none())
        {
            continue;
        }
        let until = now + Duration::days(i64::from(m.notice_days));
        // The next one only: the turns after it say nothing new.
        let next = schedule::turns(m, now, 2)
            .into_iter()
            .find(|t| t.start > now)
            .filter(|t| t.start <= until);
        if let Some(turn) = next {
            coming.push(PublicMaintenance {
                title: m.title.clone(),
                description: m.description.clone(),
                starts_at: turn.start,
                ends_at: turn.end,
                going_on: false,
                targets: on_page(&schedule::targets(db, m).await?),
            });
        }
    }
    coming.sort_by_key(|m| m.starts_at);
    let (mut going, mut past) = (Vec::new(), Vec::new());
    let since = now - Duration::days(schedule::KEPT_DAYS);
    for t in turns {
        let targets = on_page(&schedule::of_turn(db, t.id).await?);
        let starts_at = t.starts_at.with_timezone(&Utc);
        match t.ended_at.map(|at| at.with_timezone(&Utc)) {
            None => going.push(PublicMaintenance {
                title: t.title,
                description: t.description,
                starts_at,
                ends_at: t.ends_at.with_timezone(&Utc),
                going_on: true,
                targets,
            }),
            Some(ended_at) if ended_at > since => past.push(PastMaintenance {
                title: t.title,
                description: t.description,
                starts_at,
                planned_end: t.planned_end.with_timezone(&Utc),
                ended_at,
                targets,
            }),
            Some(_) => {}
        }
    }
    going.sort_by_key(|m| m.ends_at);
    past.sort_by_key(|m| std::cmp::Reverse(m.ended_at));
    going.extend(coming);
    Ok((going, past))
}

async fn published(
    db: &DatabaseConnection,
    slug: &str,
    headers: &HeaderMap,
) -> Result<status_page::Model, ApiError> {
    let none = || ApiError::not_found("상태 페이지");
    let page = status_page::Entity::find()
        .filter(status_page::Column::Slug.eq(slug))
        .filter(status_page::Column::IsPublished.eq(true))
        .one(db)
        .await?
        .ok_or_else(none)?;
    if page_door::no_password(&page) && auth::signed_in(db, headers).await?.is_none() {
        return Err(none());
    }
    Ok(page)
}

/// What a 비공개 page shows before the password (SCR-09-5): whose it is, and nothing of its state.
#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct PageDoor {
    pub title: String,
    pub logo_url: Option<String>,
    pub logo_alt: Option<String>,
    pub footer: Option<String>,
    pub powered_by: bool,
    pub language: String,
    /// None: this visitor may try a password.
    pub block: Option<Block>,
}

#[vespera::route(get, path = "/status/{slug}/door", tags = ["public"], error_status = [404])]
pub async fn door(
    State(state): State<AppState>,
    Path(slug): Path<String>,
    headers: HeaderMap,
) -> ApiResult<PageDoor> {
    let page = published(&state.db, &slug, &headers).await?;
    Ok(Json(PageDoor {
        block: page_door::blocked(&state.page_lock, page.id, &headers),
        title: page.title,
        logo_url: page.logo_url,
        logo_alt: page.logo_alt,
        footer: page.footer,
        powered_by: page.powered_by_hidden != Some(true),
        language: page.language.unwrap_or_else(|| "ko".to_string()),
    }))
}

#[derive(Debug, Deserialize, Schema, Validate)]
#[serde(rename_all = "camelCase")]
pub struct DoorInput {
    #[garde(length(chars, min = 1, max = 128))]
    pub password: String,
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct DoorOpened {
    pub title: String,
}

/// SCR-09-5-3 and 09-5-4 copy.
fn door_blocked(block: Block) -> ApiError {
    let (code, message) = match block.kind {
        BlockKind::Address => (
            "page_blocked",
            "지금 접속한 곳(IP)에서 10분 안에 10번 틀려 10분 동안 막았습니다.",
        ),
        BlockKind::Page => (
            "page_busy",
            "틀린 비밀번호가 짧은 시간에 너무 많이 들어와 1분 동안 받지 않습니다.",
        ),
    };
    ApiError::new(StatusCode::TOO_MANY_REQUESTS, code, message).with_retry_after(block.seconds)
}

/// The right password opens the page to this browser for seven days.
#[vespera::route(post, path = "/status/{slug}/door", tags = ["public"], error_status = [401, 404, 422, 429])]
pub async fn open_door(
    State(state): State<AppState>,
    Path(slug): Path<String>,
    headers: HeaderMap,
    Validated(Json(input)): Validated<Json<DoorInput>>,
) -> Result<(HeaderMap, Json<DoorOpened>), ApiError> {
    let page = published(&state.db, &slug, &headers).await?;
    let mut out = HeaderMap::new();
    // Made public while the password was typed: there is nothing to open.
    if page.is_private == Some(true) {
        // Nothing is awaited from here until a wrong password is counted.
        if let Some(block) = page_door::blocked(&state.page_lock, page.id, &headers) {
            return Err(door_blocked(block));
        }
        let hash = page.password_hash.as_deref().unwrap_or_default();
        if !auth::verify_password(&input.password, hash) {
            return Err(match page_door::wrong(&state.page_lock, &page, &headers) {
                Some(block) => door_blocked(block),
                // SCR-09-5-2 copy.
                None => ApiError::new(
                    StatusCode::UNAUTHORIZED,
                    "wrong_password",
                    "비밀번호가 맞지 않습니다.",
                ),
            });
        }
        out.insert(
            header::SET_COOKIE,
            page_door::cookie(page.id, hash, Utc::now(), state.config.secure_cookies),
        );
    }
    Ok((out, Json(DoorOpened { title: page.title })))
}

#[vespera::route(get, path = "/status/{slug}", tags = ["public"], error_status = [401, 404])]
pub async fn status_page(
    State(state): State<AppState>,
    Path(slug): Path<String>,
    Query(q): Query<PublicQuery>,
    headers: HeaderMap,
) -> ApiResult<PublicStatusPage> {
    let page = published(&state.db, &slug, &headers).await?;
    let now = Utc::now();
    if !page_door::may_see(&state.db, &page, &headers, now).await? {
        return Err(ApiError::new(
            StatusCode::UNAUTHORIZED,
            "password_needed",
            "비밀번호를 넣어야 볼 수 있습니다",
        ));
    }
    let links = status_page_monitor::Entity::find()
        .filter(status_page_monitor::Column::StatusPageId.eq(page.id))
        .order_by_asc(status_page_monitor::Column::SortOrder)
        .all(&state.db)
        .await?;
    let ids: Vec<i32> = links.iter().map(|l| l.monitor_id).collect();
    let monitors: Vec<monitor::Model> = if ids.is_empty() {
        vec![]
    } else {
        monitor::Entity::find()
            .filter(monitor::Column::Id.is_in(ids))
            .all(&state.db)
            .await?
    };
    let (offset_minutes, offset) = day_offset(q.offset_minutes)?;
    let mut history = histories(
        &state.db,
        &state.day_counts,
        &monitors,
        offset_minutes,
        offset,
        now,
    )
    .await?;
    let names: HashMap<i32, &str> = monitors.iter().map(|m| (m.id, m.name.as_str())).collect();
    let mut shown: HashMap<i32, String> = HashMap::new();
    let mut in_order: Vec<(i32, String)> = Vec::new();
    let mut out = Vec::new();
    for l in links {
        let (Some(h), Some(own)) = (history.remove(&l.monitor_id), names.get(&l.monitor_id)) else {
            continue;
        };
        let name = l.display_name.unwrap_or_else(|| (*own).to_string());
        shown.insert(l.monitor_id, name.clone());
        in_order.push((l.monitor_id, name.clone()));
        out.push(PublicMonitor {
            name,
            group_name: l.group_name,
            state: h.state,
            uptime90d: h.uptime90d,
            days: h.days,
        });
    }
    let states: Vec<PublicState> = out.iter().map(|m| m.state.clone()).collect();
    let (active_notices, past_notices) = page_notices(&state.db, page.id, &shown, now).await?;
    let (maintenances, past_maintenances) =
        page_maintenances(&state.db, page.id, &in_order, now).await?;
    // The page's own, then its customer's, then the install's (FR-044).
    let timezone = match page.timezone {
        Some(own) => own,
        None => settings::timezone_of(&state.db, Some(page.customer_id)).await?,
    };
    Ok(Json(PublicStatusPage {
        title: page.title,
        description: page.description,
        logo_url: page.logo_url,
        logo_alt: page.logo_alt,
        footer: page.footer,
        powered_by: page.powered_by_hidden != Some(true),
        is_private: page.is_private == Some(true),
        language: page.language.unwrap_or_else(|| "ko".to_string()),
        timezone,
        offset_minutes,
        overall: overall(&states),
        updated_at: now,
        monitors: out,
        active_notices,
        past_notices,
        maintenances,
        past_maintenances,
    }))
}

/// Asked at a 자체 도메인 to see whether it leads to this server (FR-035), by the server itself and
/// by an admin's browser. The names it was asked by are sealed in, so nobody can make one up.
#[vespera::route(get, path = "/domain-check", tags = ["public"])]
pub async fn domain_check(headers: HeaderMap) -> ApiResult<DomainAnswer> {
    let names = page_domain::names_asked(&headers);
    Ok(Json(page_domain::answer(&names, Utc::now())))
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct DomainPage {
    pub slug: String,
    /// 아래쪽 표시 of it, for the notices its domain shows in its place.
    pub powered_by: bool,
}

/// The page a 자체 도메인 opens, for the screens' server. One that is not published has an answer
/// too: its domain must say so, and never show the admin screens.
#[vespera::route(get, path = "/domains/{name}", tags = ["public"], error_status = [404])]
pub async fn domain_page(
    State(state): State<AppState>,
    Path(name): Path<String>,
) -> ApiResult<DomainPage> {
    let nobody = || ApiError::not_found("상태 페이지");
    let row = page_domain::owner(&state.db, &name.to_lowercase())
        .await?
        .ok_or_else(nobody)?;
    let page = status_page::Entity::find_by_id(row.status_page_id)
        .one(&state.db)
        .await?
        .ok_or_else(nobody)?;
    Ok(Json(DomainPage {
        powered_by: page.powered_by_hidden != Some(true),
        slug: page.slug,
    }))
}

/// The public page's logo. An SVG never runs as a page here: no scripts, no sniffing.
#[vespera::route(get, path = "/files/{id}", tags = ["public"], error_status = [404])]
pub async fn file(
    State(state): State<AppState>,
    Path(id): Path<i32>,
) -> Result<Response, ApiError> {
    let f = uploaded_file::Entity::find_by_id(id)
        .one(&state.db)
        .await?
        .ok_or_else(|| ApiError::not_found("파일"))?;
    let bytes = STANDARD.decode(f.data).map_err(ApiError::internal)?;
    let mut res = bytes.into_response();
    let headers = res.headers_mut();
    headers.insert(
        header::CONTENT_TYPE,
        HeaderValue::from_str(&f.mime)
            .unwrap_or(HeaderValue::from_static("application/octet-stream")),
    );
    headers.insert(
        header::X_CONTENT_TYPE_OPTIONS,
        HeaderValue::from_static("nosniff"),
    );
    headers.insert(
        header::CONTENT_SECURITY_POLICY,
        HeaderValue::from_static("default-src 'none'; style-src 'unsafe-inline'; sandbox"),
    );
    headers.insert(
        header::CACHE_CONTROL,
        HeaderValue::from_static("public, max-age=86400"),
    );
    Ok(res)
}

#[cfg(test)]
mod tests {
    use super::*;

    use PublicState::*;

    #[rstest::rstest]
    #[case::no_service(&[], Operational)]
    #[case::all_fine(&[Operational, Operational], Operational)]
    #[case::one_down(&[Operational, Outage], Degraded)]
    #[case::all_down(&[Outage, Outage], Outage)]
    #[case::maintenance(&[Operational, Maintenance], Maintenance)]
    // 감시 중지 does not count: the page says what is known of the others.
    #[case::fine_but_one_unwatched(&[Operational, Unwatched], Operational)]
    #[case::down_and_unwatched(&[Outage, Unwatched], Outage)]
    #[case::some_down_and_unwatched(&[Operational, Outage, Unwatched], Degraded)]
    #[case::none_watched(&[Unwatched, Unwatched], Unwatched)]
    fn overall_state_summarises_monitors(
        #[case] states: &[PublicState],
        #[case] whole: PublicState,
    ) {
        assert_eq!(overall(states), whole);
    }

    #[rstest::rstest]
    #[case::up(MonitorStatus::Up, false, Operational)]
    #[case::not_yet_an_outage(MonitorStatus::Pending, false, Operational)]
    #[case::down(MonitorStatus::Down, false, Outage)]
    #[case::maintenance(MonitorStatus::Maintenance, false, Maintenance)]
    #[case::paused(MonitorStatus::Paused, false, Unwatched)]
    // Nobody looks at it now, whatever it last was.
    #[case::token_lost(MonitorStatus::Up, true, Unwatched)]
    #[case::token_lost_while_down(MonitorStatus::Down, true, Unwatched)]
    #[tokio::test]
    async fn a_service_shows_what_is_known_of_it(
        #[case] status: MonitorStatus,
        #[case] token_lost: bool,
        #[case] shown: PublicState,
    ) {
        use crate::services::summaries::testing;
        let m = testing::monitor(&testing::db().await).await;
        let m = monitor::Model {
            status,
            request_headers: token_lost
                .then(|| serde_json::json!({ "Authorization": "enc:v1:AAAA" })),
            ..m
        };
        assert_eq!(public_state(&m), shown);
    }

    #[test]
    fn bars_fill_90_days_and_compute_uptime() {
        let today = NaiveDate::from_ymd_opt(2026, 12, 21).unwrap();
        let kst = FixedOffset::east_opt(9 * 3600).unwrap();
        let at = |h: u32, m: u32| {
            today
                .and_hms_opt(h, m, 0)
                .unwrap()
                .and_local_timezone(kst)
                .unwrap()
                .with_timezone(&Utc)
        };
        let count = |back: i64, ok, failed, maintenance| DayCount {
            date: today - Duration::days(back),
            counts: Counts {
                ok,
                failed,
                maintenance,
                ..Counts::default()
            },
        };
        let rows = vec![count(0, 99, 1, 0), count(1, 100, 0, 5)];
        let outage = Span {
            started_at: at(14, 10),
            resolved_at: Some(at(14, 12)),
        };
        let (days, total) = bars(&rows, std::slice::from_ref(&outage), kst, at(15, 0));
        assert_eq!(days.len(), 90);
        assert_eq!(days.last().unwrap().date, today);
        assert_eq!(days.last().unwrap().uptime, Some(99.0));
        assert_eq!(days.last().unwrap().incident_seconds, 120);
        assert_eq!(days.last().unwrap().incidents, vec![outage]);
        assert_eq!(days[88].uptime, Some(100.0));
        assert_eq!(days[88].incident_seconds, 0);
        // A failed check in maintenance marks the day 점검 and leaves its 가용률 at 100%.
        assert!(days[88].maintenance);
        assert!(!days.last().unwrap().maintenance);
        assert_eq!(days[0].uptime, None);
        assert_eq!(total, Some(99.5));
    }
}
