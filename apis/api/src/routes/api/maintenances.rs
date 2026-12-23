//! 점검 일정 (SCR-10, FR-037, FR-038): the three lists, the form, and the buttons of a turn going on.

use std::collections::{HashMap, HashSet};

use chrono::{DateTime, Duration, NaiveDate, NaiveDateTime, NaiveTime, Utc};
use garde::Validate;
use sea_orm::{
    ActiveModelTrait, ColumnTrait, ConnectionTrait, EntityTrait, PaginatorTrait, QueryFilter,
    QueryOrder, Set, TransactionTrait,
};
use serde::{Deserialize, Serialize};
use vespera::Schema;
use vespera::Validated;
use vespera::axum::Json;
use vespera::axum::extract::{Path, Query, State};
use vespera::axum::http::StatusCode;

use crate::error::{ApiError, ApiResult};
use crate::models::{
    customer, maintenance, maintenance_monitor, maintenance_page, maintenance_tag,
    maintenance_turn, maintenance_turn_monitor, monitor, status_page, tag,
};
use crate::routes::api::monitors::Deleted;
use crate::services::maintenance as service;
use crate::services::recurrence::{self, Turn};
use crate::services::settings::valid_timezone;
use crate::utils::AppState;

/// [30분 늘리기].
const EXTRA_MINUTES: i64 = 30;
/// 앞으로 5번.
const SHOWN_TURNS: usize = 5;
const TIME_IS_PAST: &str = "이미 지난 시간입니다";
/// How far ahead other schedules are compared with.
const COMPARED_DAYS: i64 = 90;

/// 요일마다.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Schema, Validate)]
#[serde(rename_all = "camelCase")]
pub struct Repeat {
    /// 1 (월) to 7 (일).
    #[garde(length(max = 7), inner(range(min = 1, max = 7)))]
    pub days: Vec<u8>,
    /// "03:00" on the clocks of timezone.
    #[garde(length(chars, min = 5, max = 5))]
    pub at: String,
    /// 진행 시간. A turn is over before the next day's begins.
    #[garde(range(min = 5, max = 1440))]
    pub length_minutes: i32,
    /// 반복 끝 (선택): the last day.
    #[garde(skip)]
    pub until: Option<NaiveDate>,
    /// 이번만 건너뛰기.
    #[garde(length(max = 400))]
    pub skipped: Vec<NaiveDate>,
}

#[derive(Debug, Deserialize, Schema, Validate)]
#[serde(rename_all = "camelCase")]
pub struct MaintenanceInput {
    #[garde(skip)]
    pub customer_id: i32,
    #[garde(length(chars, max = 100))]
    pub title: String,
    #[garde(length(chars, max = 500))]
    pub description: Option<String>,
    /// IANA time zone the times are meant in.
    #[garde(length(chars, max = 64))]
    pub timezone: String,
    /// 한 번: "2026-12-27T03:00" on the clocks of timezone.
    #[garde(length(chars, max = 19))]
    pub starts: Option<String>,
    #[garde(length(chars, max = 19))]
    pub ends: Option<String>,
    /// 요일마다; null is 한 번.
    #[garde(dive)]
    pub repeat: Option<Repeat>,
    /// 태그로 고르기: tagNames count, else monitorIds.
    #[garde(skip)]
    pub by_tag: bool,
    #[garde(length(max = 1000))]
    pub monitor_ids: Vec<i32>,
    /// The customer's tags, by name as on a monitor.
    #[garde(length(max = 200))]
    pub tag_names: Vec<String>,
    /// 알릴 상태 페이지.
    #[garde(length(max = 200))]
    pub page_ids: Vec<i32>,
    /// 며칠 전부터 알리기.
    #[garde(range(min = 1, max = 30))]
    pub notice_days: i32,
}

/// Which field is wrong, for the line under it.
fn wrong(field: &str, message: &str) -> ApiError {
    ApiError::new(StatusCode::UNPROCESSABLE_ENTITY, field, message)
}

/// The words and the times as they are stored. `began`: the start of a turn going on, which
/// stays as it is (SCR-10-8).
fn timed(
    input: &MaintenanceInput,
    began: Option<DateTime<Utc>>,
    now: DateTime<Utc>,
) -> Result<maintenance::ActiveModel, ApiError> {
    let title = input.title.trim();
    if title.is_empty() {
        return Err(wrong("title", "제목을 넣어 주세요"));
    }
    let zone: chrono_tz::Tz = Some(input.timezone.as_str())
        .filter(|tz| valid_timezone(tz))
        .and_then(|tz| tz.parse().ok())
        .ok_or_else(|| wrong("timezone", "시간대 형식이 틀렸습니다"))?;
    let mut am = maintenance::ActiveModel {
        customer_id: Set(input.customer_id),
        title: Set(title.to_string()),
        description: Set(input
            .description
            .as_deref()
            .map(str::trim)
            .filter(|d| !d.is_empty())
            .map(str::to_string)),
        timezone: Set(input.timezone.clone()),
        starts_at: Set(None),
        ends_at: Set(None),
        weekdays: Set(None),
        start_time: Set(None),
        length_minutes: Set(None),
        repeat_from: Set(None),
        repeat_until: Set(None),
        skipped: Set(None),
        by_tag: Set(input.by_tag),
        notice_days: Set(input.notice_days),
        ..Default::default()
    };
    if let Some(repeat) = &input.repeat {
        let mut days = repeat.days.clone();
        days.sort_unstable();
        days.dedup();
        if days.is_empty() {
            return Err(wrong("days", "요일을 하나 이상 골라 주세요"));
        }
        if NaiveTime::parse_from_str(&repeat.at, "%H:%M").is_err() {
            return Err(wrong("at", "시작 시각을 넣어 주세요"));
        }
        let today = now.with_timezone(&zone).date_naive();
        if repeat.until.is_some_and(|until| until < today) {
            return Err(wrong("until", "반복 끝은 오늘이거나 그 뒤여야 합니다"));
        }
        am.weekdays = Set(Some(serde_json::json!(days)));
        am.start_time = Set(Some(repeat.at.clone()));
        am.length_minutes = Set(Some(repeat.length_minutes));
        am.repeat_from = Set(Some(today));
        am.repeat_until = Set(repeat.until);
        am.skipped = Set(Some(serde_json::json!(repeat.skipped)));
        return Ok(am);
    }
    let instant = |text: Option<&str>| {
        let wall = NaiveDateTime::parse_from_str(text?.get(..16)?, "%Y-%m-%dT%H:%M").ok()?;
        Some(recurrence::instant(zone, wall.date(), wall.time()))
    };
    // 지금부터: one that should have begun already begins now.
    let start = match began {
        Some(began) => began,
        None => instant(input.starts.as_deref())
            .ok_or_else(|| wrong("starts", "시작을 넣어 주세요"))?
            .max(now),
    };
    let planned = instant(input.starts.as_deref()).unwrap_or(start);
    let end = instant(input.ends.as_deref()).ok_or_else(|| wrong("ends", "끝을 넣어 주세요"))?;
    if end <= planned {
        return Err(wrong("ends", "끝은 시작보다 뒤여야 합니다"));
    }
    if end <= now {
        return Err(wrong("ends", TIME_IS_PAST));
    }
    am.starts_at = Set(Some(start.fixed_offset()));
    am.ends_at = Set(Some(end.fixed_offset()));
    Ok(am)
}

/// 한 번 whose end has passed, or 요일마다 after its last day: there is nothing to come of it.
pub fn is_over(input: &MaintenanceInput, now: DateTime<Utc>) -> bool {
    timed(input, None, now)
        .is_err_and(|e| e.code == "until" || e.code == "ends" && e.message == TIME_IS_PAST)
}

/// All of them the customer's own (FR-003). Returns the ids of the tags.
async fn own<C: ConnectionTrait>(db: &C, input: &MaintenanceInput) -> Result<Vec<i32>, ApiError> {
    let all = |ids: &[i32]| ids.iter().collect::<HashSet<_>>().len() as u64;
    if customer::Entity::find_by_id(input.customer_id)
        .one(db)
        .await?
        .is_none()
    {
        return Err(ApiError::not_found("고객"));
    }
    let monitors = monitor::Entity::find()
        .filter(monitor::Column::Id.is_in(input.monitor_ids.clone()))
        .filter(monitor::Column::CustomerId.eq(input.customer_id))
        .count(db)
        .await?;
    let tags: Vec<i32> = tag::Entity::find()
        .filter(tag::Column::Name.is_in(input.tag_names.clone()))
        .filter(tag::Column::CustomerId.eq(input.customer_id))
        .all(db)
        .await?
        .into_iter()
        .map(|t| t.id)
        .collect();
    let pages = status_page::Entity::find()
        .filter(status_page::Column::Id.is_in(input.page_ids.clone()))
        .filter(status_page::Column::CustomerId.eq(input.customer_id))
        .count(db)
        .await?;
    let names: HashSet<&String> = input.tag_names.iter().collect();
    if monitors != all(&input.monitor_ids) || tags.len() != names.len() {
        return Err(ApiError::not_found("감시 대상"));
    }
    if pages != all(&input.page_ids) {
        return Err(ApiError::not_found("상태 페이지"));
    }
    if input.by_tag && tags.is_empty() {
        return Err(wrong("targets", "태그를 하나 이상 골라 주세요"));
    }
    if !input.by_tag && input.monitor_ids.is_empty() {
        return Err(wrong("targets", "감시 대상을 하나 이상 골라 주세요"));
    }
    Ok(tags)
}

/// Puts the chosen monitors, tags and pages in place of those there were.
async fn link<C: ConnectionTrait>(
    db: &C,
    id: i32,
    input: &MaintenanceInput,
    tags: &[i32],
) -> Result<(), ApiError> {
    let set = |ids: &[i32]| ids.iter().copied().collect::<HashSet<i32>>();
    maintenance_monitor::Entity::delete_many()
        .filter(maintenance_monitor::Column::MaintenanceId.eq(id))
        .exec(db)
        .await?;
    maintenance_tag::Entity::delete_many()
        .filter(maintenance_tag::Column::MaintenanceId.eq(id))
        .exec(db)
        .await?;
    maintenance_page::Entity::delete_many()
        .filter(maintenance_page::Column::MaintenanceId.eq(id))
        .exec(db)
        .await?;
    // Only the kind that counts: the other would come back with a later change.
    if input.by_tag {
        for tag_id in set(tags) {
            maintenance_tag::ActiveModel {
                maintenance_id: Set(id),
                tag_id: Set(tag_id),
            }
            .insert(db)
            .await?;
        }
    } else {
        for monitor_id in set(&input.monitor_ids) {
            maintenance_monitor::ActiveModel {
                maintenance_id: Set(id),
                monitor_id: Set(monitor_id),
            }
            .insert(db)
            .await?;
        }
    }
    for status_page_id in set(&input.page_ids) {
        maintenance_page::ActiveModel {
            maintenance_id: Set(id),
            status_page_id: Set(status_page_id),
        }
        .insert(db)
        .await?;
    }
    Ok(())
}

#[derive(Debug, Clone, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct MaintenanceItem {
    pub id: i32,
    /// The same, by the name it has in the other lists: there id is the turn's.
    pub maintenance_id: i32,
    pub customer_id: i32,
    pub title: String,
    pub timezone: String,
    /// The next turn: 한 번's, or the first one to come that is not skipped.
    pub starts_at: DateTime<Utc>,
    pub ends_at: DateTime<Utc>,
    pub repeat: Option<Repeat>,
    /// By name. By tag: those that have one of the tags now.
    pub targets: Vec<String>,
    /// The tags, when chosen by tag.
    pub tags: Vec<String>,
    /// Titles of 알릴 상태 페이지.
    pub pages: Vec<String>,
    /// A turn of it goes on until then: 취소 does not end that one.
    pub running_until: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct TurnItem {
    pub id: i32,
    /// The same, by its name: what [30분 늘리기] and [지금 끝내기] take.
    pub turn_id: i32,
    pub maintenance_id: i32,
    pub customer_id: i32,
    pub title: String,
    pub timezone: String,
    pub starts_at: DateTime<Utc>,
    /// 예정 15:00까지.
    pub planned_end: DateTime<Utc>,
    /// When it ends now, after [30분 늘리기].
    pub ends_at: DateTime<Utc>,
    /// When it really ended; null while it goes on.
    pub ended_at: Option<DateTime<Utc>>,
    pub repeat: Option<Repeat>,
    /// Settled when it began.
    pub targets: Vec<String>,
    pub tags: Vec<String>,
    pub pages: Vec<String>,
    /// The next turn of a repeating one.
    pub next_at: Option<DateTime<Utc>>,
    /// Another turn that goes on for some of its targets: [지금 끝내기] leaves those 점검 중.
    pub still: Option<StillOn>,
}

/// '‘서버 이전 점검’이 16:00까지 남아 있어 사내 위키는 계속 점검 중입니다' (SCR-10-7-5).
#[derive(Debug, Clone, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct StillOn {
    pub title: String,
    pub ends_at: DateTime<Utc>,
    /// The shared targets.
    pub targets: Vec<String>,
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct MaintenanceLists {
    /// 예정, soonest first.
    pub upcoming: Vec<MaintenanceItem>,
    /// 진행 중, the one that ends first on top.
    pub running: Vec<TurnItem>,
    /// 끝남, the latest first, 30 days.
    pub ended: Vec<TurnItem>,
}

fn repeat_of(m: &maintenance::Model) -> Option<Repeat> {
    Some(Repeat {
        days: service::weekly(m)?
            .days
            .iter()
            .map(|d| d.number_from_monday() as u8)
            .collect(),
        at: m.start_time.clone()?,
        length_minutes: m.length_minutes?,
        until: m.repeat_until,
        skipped: service::skipped(m),
    })
}

/// What the lists say of each schedule, asked for all of them at once.
struct Names {
    monitors: HashMap<i32, String>,
    pages: HashMap<i32, Vec<String>>,
    tags: HashMap<i32, Vec<String>>,
}

async fn names<C: ConnectionTrait>(db: &C) -> Result<Names, ApiError> {
    let monitors = monitor::Entity::find()
        .all(db)
        .await?
        .into_iter()
        .map(|m| (m.id, m.name))
        .collect();
    let mut pages: HashMap<i32, Vec<String>> = HashMap::new();
    for (link, page) in maintenance_page::Entity::find()
        .find_also_related(status_page::Entity)
        .order_by_asc(status_page::Column::Title)
        .all(db)
        .await?
    {
        pages
            .entry(link.maintenance_id)
            .or_default()
            .extend(page.map(|p| p.title));
    }
    let mut tags: HashMap<i32, Vec<String>> = HashMap::new();
    for (link, tag) in maintenance_tag::Entity::find()
        .find_also_related(tag::Entity)
        .order_by_asc(tag::Column::Name)
        .all(db)
        .await?
    {
        tags.entry(link.maintenance_id)
            .or_default()
            .extend(tag.map(|t| t.name));
    }
    Ok(Names {
        monitors,
        pages,
        tags,
    })
}

impl Names {
    fn of(&self, ids: &[i32]) -> Vec<String> {
        let mut out: Vec<String> = ids
            .iter()
            .filter_map(|id| self.monitors.get(id))
            .cloned()
            .collect();
        out.sort();
        out
    }
}

#[derive(Debug, Deserialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct ListQuery {
    pub customer_id: Option<i32>,
}

#[vespera::route(get, tags = ["maintenances"])]
pub async fn list(
    State(state): State<AppState>,
    Query(q): Query<ListQuery>,
) -> ApiResult<MaintenanceLists> {
    let db = &state.db;
    let now = Utc::now();
    let mut find = maintenance::Entity::find();
    if let Some(id) = q.customer_id {
        find = find.filter(maintenance::Column::CustomerId.eq(id));
    }
    let schedules: HashMap<i32, maintenance::Model> =
        find.all(db).await?.into_iter().map(|m| (m.id, m)).collect();
    let turns = maintenance_turn::Entity::find()
        .filter(maintenance_turn::Column::MaintenanceId.is_in(schedules.keys().copied()))
        .all(db)
        .await?;
    let names = names(db).await?;
    let mut settled: HashMap<i32, Vec<i32>> = HashMap::new();
    for link in maintenance_turn_monitor::Entity::find().all(db).await? {
        settled
            .entry(link.maintenance_turn_id)
            .or_default()
            .push(link.monitor_id);
    }
    let of = |turn: i32| settled.get(&turn).map(Vec::as_slice).unwrap_or(&[]);
    let next = |m: &maintenance::Model| {
        service::turns(m, now, 2)
            .into_iter()
            .find(|t| t.start > now)
    };

    let mut upcoming = Vec::new();
    for m in schedules.values() {
        let Some(turn) = next(m) else { continue };
        upcoming.push(MaintenanceItem {
            id: m.id,
            maintenance_id: m.id,
            customer_id: m.customer_id,
            title: m.title.clone(),
            timezone: m.timezone.clone(),
            starts_at: turn.start,
            ends_at: turn.end,
            repeat: repeat_of(m),
            targets: names.of(&service::targets(db, m).await?),
            tags: names.tags.get(&m.id).cloned().unwrap_or_default(),
            pages: names.pages.get(&m.id).cloned().unwrap_or_default(),
            running_until: turns
                .iter()
                .find(|t| t.maintenance_id == m.id && t.ended_at.is_none())
                .map(|t| t.ends_at.with_timezone(&Utc)),
        });
    }
    upcoming.sort_by_key(|m| (m.starts_at, m.id));

    // Of every customer's: a monitor belongs to one, so only theirs can share a target.
    let still = |t: &maintenance_turn::Model| {
        let mine = of(t.id);
        turns
            .iter()
            .filter(|o| o.id != t.id && o.ended_at.is_none() && t.ended_at.is_none())
            .filter(|o| of(o.id).iter().any(|id| mine.contains(id)))
            .max_by_key(|o| o.ends_at)
            .map(|o| {
                let shared: Vec<i32> = of(o.id)
                    .iter()
                    .copied()
                    .filter(|id| mine.contains(id))
                    .collect();
                StillOn {
                    title: o.title.clone(),
                    ends_at: o.ends_at.with_timezone(&Utc),
                    targets: names.of(&shared),
                }
            })
    };
    let item = |t: &maintenance_turn::Model| {
        let m = &schedules[&t.maintenance_id];
        TurnItem {
            id: t.id,
            turn_id: t.id,
            maintenance_id: m.id,
            customer_id: m.customer_id,
            title: t.title.clone(),
            timezone: m.timezone.clone(),
            starts_at: t.starts_at.with_timezone(&Utc),
            planned_end: t.planned_end.with_timezone(&Utc),
            ends_at: t.ends_at.with_timezone(&Utc),
            ended_at: t.ended_at.map(|at| at.with_timezone(&Utc)),
            repeat: repeat_of(m),
            targets: names.of(of(t.id)),
            tags: names.tags.get(&m.id).cloned().unwrap_or_default(),
            pages: names.pages.get(&m.id).cloned().unwrap_or_default(),
            next_at: next(m).map(|t| t.start),
            still: still(t),
        }
    };
    let (mut running, mut ended): (Vec<TurnItem>, Vec<TurnItem>) =
        turns.iter().map(item).partition(|t| t.ended_at.is_none());
    running.sort_by_key(|t| (t.ends_at, t.id));
    ended.retain(|t| {
        t.ended_at
            .is_some_and(|at| at > now - Duration::days(service::KEPT_DAYS))
    });
    ended.sort_by_key(|t| std::cmp::Reverse((t.ended_at, t.id)));
    Ok(Json(MaintenanceLists {
        upcoming,
        running,
        ended,
    }))
}

/// The form filled in (SCR-10-8): times on the clocks of its zone.
#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct MaintenanceDetail {
    pub id: i32,
    pub customer_id: i32,
    pub title: String,
    pub description: Option<String>,
    pub timezone: String,
    pub starts: Option<String>,
    pub ends: Option<String>,
    pub repeat: Option<Repeat>,
    pub by_tag: bool,
    pub monitor_ids: Vec<i32>,
    pub tag_names: Vec<String>,
    pub page_ids: Vec<i32>,
    pub notice_days: i32,
    /// A turn of it goes on until then.
    pub running_until: Option<DateTime<Utc>>,
}

/// One that can still be changed: not cancelled, and not over.
async fn editable<C: ConnectionTrait>(
    db: &C,
    id: i32,
    now: DateTime<Utc>,
) -> Result<(maintenance::Model, Option<maintenance_turn::Model>), ApiError> {
    let m = maintenance::Entity::find_by_id(id)
        .filter(maintenance::Column::CancelledAt.is_null())
        .one(db)
        .await?
        .ok_or_else(|| ApiError::not_found("점검 일정"))?;
    let going = maintenance_turn::Entity::find()
        .filter(maintenance_turn::Column::MaintenanceId.eq(id))
        .filter(maintenance_turn::Column::EndedAt.is_null())
        .one(db)
        .await?;
    // 한 번 ended early has time left, but no turn to come.
    let over = going.is_none()
        && (service::turns(&m, now, 1).is_empty()
            || m.weekdays.is_none()
                && maintenance_turn::Entity::find()
                    .filter(maintenance_turn::Column::MaintenanceId.eq(id))
                    .count(db)
                    .await?
                    > 0);
    if over {
        return Err(ApiError::not_found("점검 일정"));
    }
    Ok((m, going))
}

async fn detail<C: ConnectionTrait>(
    db: &C,
    m: maintenance::Model,
    going: Option<maintenance_turn::Model>,
) -> Result<MaintenanceDetail, ApiError> {
    let zone = service::zone(&m);
    let wall = |at: Option<DateTime<chrono::FixedOffset>>| {
        at.map(|t| t.with_timezone(&zone).format("%Y-%m-%dT%H:%M").to_string())
    };
    Ok(MaintenanceDetail {
        monitor_ids: maintenance_monitor::Entity::find()
            .filter(maintenance_monitor::Column::MaintenanceId.eq(m.id))
            .all(db)
            .await?
            .into_iter()
            .map(|l| l.monitor_id)
            .collect(),
        tag_names: maintenance_tag::Entity::find()
            .filter(maintenance_tag::Column::MaintenanceId.eq(m.id))
            .find_also_related(tag::Entity)
            .order_by_asc(tag::Column::Name)
            .all(db)
            .await?
            .into_iter()
            .filter_map(|(_, tag)| tag.map(|t| t.name))
            .collect(),
        page_ids: maintenance_page::Entity::find()
            .filter(maintenance_page::Column::MaintenanceId.eq(m.id))
            .all(db)
            .await?
            .into_iter()
            .map(|l| l.status_page_id)
            .collect(),
        starts: wall(m.starts_at),
        // After [30분 늘리기] the end is the turn's.
        ends: wall(match &going {
            Some(turn) if m.weekdays.is_none() => Some(turn.ends_at),
            _ => m.ends_at,
        }),
        repeat: repeat_of(&m),
        running_until: going.map(|t| t.ends_at.with_timezone(&Utc)),
        id: m.id,
        customer_id: m.customer_id,
        title: m.title,
        description: m.description,
        timezone: m.timezone,
        by_tag: m.by_tag,
        notice_days: m.notice_days,
    })
}

#[vespera::route(get, path = "/{id}", tags = ["maintenances"], error_status = [404])]
pub async fn get(
    State(state): State<AppState>,
    Path(id): Path<i32>,
) -> ApiResult<MaintenanceDetail> {
    let (m, going) = editable(&state.db, id, Utc::now()).await?;
    Ok(Json(detail(&state.db, m, going).await?))
}

/// Those of a customer that are not over, as they would be edited (설정 파일).
pub async fn to_come<C: ConnectionTrait>(
    db: &C,
    customer_id: i32,
    now: DateTime<Utc>,
) -> Result<Vec<MaintenanceDetail>, ApiError> {
    let ids: Vec<i32> = maintenance::Entity::find()
        .filter(maintenance::Column::CustomerId.eq(customer_id))
        .filter(maintenance::Column::CancelledAt.is_null())
        .order_by_asc(maintenance::Column::Id)
        .all(db)
        .await?
        .into_iter()
        .map(|m| m.id)
        .collect();
    let mut out = Vec::new();
    for id in ids {
        match editable(db, id, now).await {
            Ok((m, going)) => out.push(detail(db, m, going).await?),
            Err(over) if over.status == StatusCode::NOT_FOUND.as_u16() => {}
            Err(e) => return Err(e),
        }
    }
    Ok(out)
}

/// Begins at once when it is time already, rather than at the next look at the clock.
pub async fn begin_due(state: &AppState) -> Result<(), ApiError> {
    for id in service::step(&state.db, Utc::now()).await? {
        state.engine.reload(id);
    }
    Ok(())
}

/// Puts a new one in. One that is due begins at the next look at the clock (`begin_due`).
pub async fn add<C: ConnectionTrait>(
    db: &C,
    input: &MaintenanceInput,
    now: DateTime<Utc>,
) -> Result<maintenance::Model, ApiError> {
    let mut am = timed(input, None, now)?;
    am.created_at = Set(now.fixed_offset());
    let tags = own(db, input).await?;
    let m = am.insert(db).await?;
    link(db, m.id, input, &tags).await?;
    Ok(m)
}

#[vespera::route(post, tags = ["maintenances"], error_status = [404, 422])]
pub async fn create(
    State(state): State<AppState>,
    Validated(Json(input)): Validated<Json<MaintenanceInput>>,
) -> ApiResult<MaintenanceDetail> {
    let now = Utc::now();
    let txn = state.db.begin().await?;
    let m = add(&txn, &input, now).await?;
    txn.commit().await?;
    begin_due(&state).await?;
    let (m, going) = editable(&state.db, m.id, now).await?;
    Ok(Json(detail(&state.db, m, going).await?))
}

/// Puts what is typed in place of what a schedule had. `began`: the start of the turn of a 한 번 that
/// goes on.
pub async fn change<C: ConnectionTrait>(
    db: &C,
    before: &maintenance::Model,
    input: &MaintenanceInput,
    began: Option<DateTime<Utc>>,
    now: DateTime<Utc>,
) -> Result<maintenance::Model, ApiError> {
    let mut am = timed(input, began, now)?;
    // The days it may fall on do not move with a change.
    if let (Some(from), true) = (before.repeat_from, input.repeat.is_some()) {
        am.repeat_from = Set(Some(from));
    }
    am.id = Set(before.id);
    am.updated_at = Set(Some(now.fixed_offset()));
    let tags = own(db, input).await?;
    let m = am.update(db).await?;
    link(db, before.id, input, &tags).await?;
    Ok(m)
}

/// While a turn goes on: 한 번 changes at once, except its start; 요일마다 from the next turn.
#[vespera::route(put, path = "/{id}", tags = ["maintenances"], error_status = [404, 409, 422])]
pub async fn update(
    State(state): State<AppState>,
    Path(id): Path<i32>,
    Validated(Json(mut input)): Validated<Json<MaintenanceInput>>,
) -> ApiResult<MaintenanceDetail> {
    // One due this very moment begins as it was.
    begin_due(&state).await?;
    let now = Utc::now();
    let (before, going) = editable(&state.db, id, now).await?;
    // It stays with its customer: its targets and pages are theirs.
    input.customer_id = before.customer_id;
    let once_going = going.clone().filter(|_| before.weekdays.is_none());
    if going.is_some() && before.weekdays.is_none() != input.repeat.is_none() {
        return Err(ApiError::conflict(
            "maintenance_going_on",
            "진행 중인 점검은 반복을 바꿀 수 없습니다",
        ));
    }
    let began = once_going.as_ref().map(|t| t.starts_at.with_timezone(&Utc));
    let was = detail(&state.db, before.clone(), None).await?;
    let same_targets = was.by_tag == input.by_tag
        && if input.by_tag {
            was.tag_names.iter().collect::<HashSet<_>>()
                == input.tag_names.iter().collect::<HashSet<_>>()
        } else {
            was.monitor_ids.iter().collect::<HashSet<_>>()
                == input.monitor_ids.iter().collect::<HashSet<_>>()
        };
    let txn = state.db.begin().await?;
    let m = change(&txn, &before, &input, began, now).await?;
    txn.commit().await?;
    if let Some(turn) = once_going {
        let wanted = if same_targets {
            None
        } else {
            Some(service::targets(&state.db, &m).await?)
        };
        for id in service::amend(&state.db, turn, &m, wanted, now).await? {
            state.engine.reload(id);
        }
    }
    begin_due(&state).await?;
    let (m, going) = editable(&state.db, id, now).await?;
    Ok(Json(detail(&state.db, m, going).await?))
}

/// [점검 취소]: 요일마다 as a whole. A turn going on runs to its end.
#[vespera::route(delete, path = "/{id}", tags = ["maintenances"], error_status = [404])]
pub async fn cancel(State(state): State<AppState>, Path(id): Path<i32>) -> ApiResult<Deleted> {
    let now = Utc::now();
    let (m, _) = editable(&state.db, id, now).await?;
    service::cancel(&state.db, m, now).await?;
    Ok(Json(Deleted { id }))
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct Extended {
    /// '15:30까지 늘렸습니다'.
    pub ends_at: DateTime<Utc>,
}

fn turn_over() -> ApiError {
    ApiError::conflict("maintenance_over", "이미 끝난 점검입니다")
}

/// [30분 늘리기] of a turn going on.
#[vespera::route(post, path = "/turns/{id}/extend", tags = ["maintenances"], error_status = [409])]
pub async fn extend(State(state): State<AppState>, Path(id): Path<i32>) -> ApiResult<Extended> {
    let ends_at = service::extend(&state.db, id, Duration::minutes(EXTRA_MINUTES))
        .await?
        .ok_or_else(turn_over)?;
    Ok(Json(Extended { ends_at }))
}

/// [지금 끝내기] of a turn going on.
#[vespera::route(post, path = "/turns/{id}/end", tags = ["maintenances"], error_status = [409])]
pub async fn end(State(state): State<AppState>, Path(id): Path<i32>) -> ApiResult<Deleted> {
    let changed = service::finish(&state.db, id, Utc::now())
        .await?
        .ok_or_else(turn_over)?;
    for id in changed {
        state.engine.reload(id);
    }
    Ok(Json(Deleted { id }))
}

/// What the form asks as its times change (SCR-10-3).
#[derive(Debug, Deserialize, Schema, Validate)]
#[serde(rename_all = "camelCase")]
pub struct PlanInput {
    /// The one being changed: it does not overlap itself.
    #[garde(skip)]
    pub id: Option<i32>,
    #[garde(dive)]
    pub schedule: MaintenanceInput,
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct PlannedTurn {
    pub day: NaiveDate,
    pub starts_at: DateTime<Utc>,
    pub ends_at: DateTime<Utc>,
    /// 건너뜀.
    pub skipped: bool,
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct Overlap {
    pub day: NaiveDate,
    pub title: String,
    /// The monitors both are for, by name.
    pub targets: Vec<String>,
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct Plan {
    /// 앞으로 5번, the skipped ones too.
    pub turns: Vec<PlannedTurn>,
    /// The first time it meets another 점검 for some of the same monitors.
    pub overlap: Option<Overlap>,
}

/// A schedule as it would be stored, for asking when its turns are.
fn drafted(input: &MaintenanceInput, now: DateTime<Utc>) -> Option<maintenance::Model> {
    let draft = MaintenanceInput {
        title: "-".to_string(),
        description: None,
        timezone: input.timezone.clone(),
        starts: input.starts.clone(),
        ends: input.ends.clone(),
        repeat: input.repeat.clone(),
        monitor_ids: vec![],
        tag_names: vec![],
        page_ids: vec![],
        ..*input
    };
    let mut am = timed(&draft, None, now).ok()?;
    am.id = Set(0);
    am.cancelled_at = Set(None);
    am.created_at = Set(now.fixed_offset());
    am.updated_at = Set(None);
    sea_orm::TryIntoModel::try_into_model(am).ok()
}

#[vespera::route(post, path = "/plan", tags = ["maintenances"], error_status = [422])]
pub async fn plan(
    State(state): State<AppState>,
    Validated(Json(input)): Validated<Json<PlanInput>>,
) -> ApiResult<Plan> {
    let now = Utc::now();
    let Some(m) = drafted(&input.schedule, now) else {
        return Ok(Json(Plan {
            turns: vec![],
            overlap: None,
        }));
    };
    let out = service::skipped(&m);
    let turns = service::weekly(&m).map_or(vec![], |weekly| {
        weekly
            .turns(now)
            .filter(|t| t.start > now)
            .take(SHOWN_TURNS)
            .map(|t| PlannedTurn {
                day: t.date,
                starts_at: t.start,
                ends_at: t.end,
                skipped: out.contains(&t.date),
            })
            .collect()
    });
    Ok(Json(Plan {
        turns,
        overlap: overlap(&state.db, &input, &m, now).await?,
    }))
}

/// The monitors the form has chosen: by tag, those that have one of the tags now.
async fn chosen<C: ConnectionTrait>(
    db: &C,
    input: &MaintenanceInput,
) -> Result<HashSet<i32>, ApiError> {
    if !input.by_tag {
        return Ok(input.monitor_ids.iter().copied().collect());
    }
    let tags = tag::Entity::find()
        .filter(tag::Column::Name.is_in(input.tag_names.clone()))
        .filter(tag::Column::CustomerId.eq(input.customer_id))
        .all(db)
        .await?
        .into_iter()
        .map(|t| t.id)
        .collect();
    Ok(service::tagged(db, tags).await?.into_iter().collect())
}

/// Told only when both are for some of the same monitors (유진 12/22): others at the same time are
/// no concern of this one. A turn going on has the monitors it began with.
async fn overlap<C: ConnectionTrait>(
    db: &C,
    input: &PlanInput,
    m: &maintenance::Model,
    now: DateTime<Utc>,
) -> Result<Option<Overlap>, ApiError> {
    let chosen = chosen(db, &input.schedule).await?;
    if chosen.is_empty() {
        return Ok(None);
    }
    let horizon = now + Duration::days(COMPARED_DAYS);
    let ahead = |m: &maintenance::Model| -> Vec<Turn> {
        service::turns(m, now, COMPARED_DAYS as usize)
            .into_iter()
            .take_while(|t| t.start < horizon)
            .collect()
    };
    let mine = ahead(m);
    let mut first: Option<(&Turn, String, Vec<i32>)> = None;
    for other in maintenance::Entity::find()
        .filter(maintenance::Column::CustomerId.eq(input.schedule.customer_id))
        .filter(maintenance::Column::Id.ne(input.id.unwrap_or(0)))
        .order_by_asc(maintenance::Column::Id)
        .all(db)
        .await?
    {
        let to_come = ahead(&other).into_iter().filter(|t| t.start > now);
        let mut theirs = vec![(
            to_come.collect::<Vec<_>>(),
            service::targets(db, &other).await?,
        )];
        if let Some(going) = maintenance_turn::Entity::find()
            .filter(maintenance_turn::Column::MaintenanceId.eq(other.id))
            .filter(maintenance_turn::Column::EndedAt.is_null())
            .one(db)
            .await?
        {
            let turn = Turn {
                date: going.day,
                start: going.starts_at.with_timezone(&Utc),
                end: going.ends_at.with_timezone(&Utc),
            };
            theirs.push((vec![turn], service::of_turn(db, going.id).await?));
        }
        for (turns, monitors) in theirs {
            let shared: Vec<i32> = monitors
                .into_iter()
                .filter(|id| chosen.contains(id))
                .collect();
            let met = mine.iter().find(|t| turns.iter().any(|o| t.overlaps(o)));
            if let Some(t) = met.filter(|_| !shared.is_empty())
                && first.as_ref().is_none_or(|(at, ..)| t.start < at.start)
            {
                first = Some((t, other.title.clone(), shared));
            }
        }
    }
    let Some((turn, title, shared)) = first else {
        return Ok(None);
    };
    let targets = monitor::Entity::find()
        .filter(monitor::Column::Id.is_in(shared))
        .order_by_asc(monitor::Column::Name)
        .all(db)
        .await?
        .into_iter()
        .map(|m| m.name)
        .collect();
    Ok(Some(Overlap {
        day: turn.date,
        title,
        targets,
    }))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::monitor::MonitorStatus;
    use crate::models::{monitor_tag, status_page as page, status_page_monitor};
    use crate::routes::api::public::{PublicQuery, PublicState, PublicStatusPage, status_page};
    use crate::routes::api::status_pages::preview;
    use crate::services::summaries::testing;
    use rstest::rstest;
    use vespera::axum::response::IntoResponse;

    struct Shop {
        state: AppState,
        customer: i32,
        /// 사내 위키, 야간 백업.
        monitors: [i32; 2],
        page: i32,
    }

    /// One page that shows the first monitor as '위키', and not the other.
    async fn shop() -> Shop {
        let state = testing::state().await;
        let db = &state.db;
        let backup = testing::monitor(db).await;
        let wiki = monitor::ActiveModel {
            customer_id: Set(backup.customer_id),
            name: Set("사내 위키(내부 10.0.0.7)".to_string()),
            kind: Set(backup.kind.clone()),
            status: Set(MonitorStatus::Up),
            created_at: Set(backup.created_at),
            ..Default::default()
        }
        .insert(db)
        .await
        .unwrap();
        let page = page::ActiveModel {
            customer_id: Set(backup.customer_id),
            slug: Set("some".to_string()),
            title: Set("서비스 상태".to_string()),
            is_published: Set(true),
            created_at: Set(backup.created_at),
            ..Default::default()
        }
        .insert(db)
        .await
        .unwrap();
        status_page_monitor::ActiveModel {
            status_page_id: Set(page.id),
            monitor_id: Set(wiki.id),
            display_name: Set(Some("위키".to_string())),
            sort_order: Set(0),
            ..Default::default()
        }
        .insert(db)
        .await
        .unwrap();
        Shop {
            customer: backup.customer_id,
            monitors: [wiki.id, backup.id],
            page: page.id,
            state,
        }
    }

    /// Wall time in Seoul, this many minutes from now.
    fn wall(minutes: i64) -> Option<String> {
        let at = Utc::now() + Duration::minutes(minutes);
        let there = at.with_timezone(&chrono_tz::Asia::Seoul);
        Some(there.format("%Y-%m-%dT%H:%M").to_string())
    }

    impl Shop {
        fn input(&self, from: i64, to: i64) -> MaintenanceInput {
            MaintenanceInput {
                customer_id: self.customer,
                title: " 서버 점검 ".to_string(),
                description: Some(" ".to_string()),
                timezone: "Asia/Seoul".to_string(),
                starts: wall(from),
                ends: wall(to),
                repeat: None,
                by_tag: false,
                monitor_ids: self.monitors.to_vec(),
                tag_names: vec![],
                page_ids: vec![self.page],
                notice_days: 7,
            }
        }

        async fn save(&self, input: MaintenanceInput) -> Result<MaintenanceDetail, ApiError> {
            create(State(self.state.clone()), Validated(Json(input)))
                .await
                .map(|Json(d)| d)
        }

        async fn change(
            &self,
            id: i32,
            input: MaintenanceInput,
        ) -> Result<MaintenanceDetail, ApiError> {
            update(State(self.state.clone()), Path(id), Validated(Json(input)))
                .await
                .map(|Json(d)| d)
        }

        async fn lists(&self) -> MaintenanceLists {
            let q = Query(ListQuery {
                customer_id: Some(self.customer),
            });
            list(State(self.state.clone()), q).await.unwrap().0
        }

        async fn public(&self) -> PublicStatusPage {
            let q = Query(PublicQuery {
                offset_minutes: None,
            });
            status_page(
                State(self.state.clone()),
                Path("some".to_string()),
                q,
                Default::default(),
            )
            .await
            .unwrap()
            .0
        }

        async fn status(&self, id: i32) -> MonitorStatus {
            monitor::Entity::find_by_id(id)
                .one(&self.state.db)
                .await
                .unwrap()
                .unwrap()
                .status
        }
    }

    fn weekly(days: &[u8]) -> Option<Repeat> {
        Some(Repeat {
            days: days.to_vec(),
            at: "03:00".to_string(),
            length_minutes: 60,
            until: None,
            skipped: vec![],
        })
    }

    async fn refused<T>(r: Result<T, ApiError>) -> (u16, String) {
        let response = r.err().expect("refused").into_response();
        let status = response.status().as_u16();
        let body = vespera::axum::body::to_bytes(response.into_body(), 4096)
            .await
            .unwrap();
        let json: serde_json::Value = serde_json::from_slice(&body).unwrap();
        (
            status,
            json["code"].as_str().unwrap_or_default().to_string(),
        )
    }

    #[rstest]
    #[case::no_title("title", |i: &mut MaintenanceInput| i.title = " ".into())]
    #[case::zone("timezone", |i: &mut MaintenanceInput| i.timezone = "Asia/Nowhere".into())]
    #[case::no_start("starts", |i: &mut MaintenanceInput| i.starts = None)]
    #[case::no_end("ends", |i: &mut MaintenanceInput| i.ends = Some("x".into()))]
    #[case::end_first("ends", |i: &mut MaintenanceInput| i.ends = wall(30))]
    #[case::over("ends", |i: &mut MaintenanceInput| { i.starts = wall(-60); i.ends = wall(-5) })]
    #[case::no_target("targets", |i: &mut MaintenanceInput| i.monitor_ids = vec![])]
    #[case::no_tag("targets", |i: &mut MaintenanceInput| i.by_tag = true)]
    #[case::no_day("days", |i: &mut MaintenanceInput| i.repeat = weekly(&[]))]
    #[case::no_time("at", |i: &mut MaintenanceInput| {
        i.repeat = weekly(&[7]).map(|r| Repeat { at: "25:00".into(), ..r })
    })]
    #[case::ended_already("until", |i: &mut MaintenanceInput| {
        i.repeat = weekly(&[7]).map(|r| Repeat { until: "2020-01-01".parse().ok(), ..r })
    })]
    #[tokio::test]
    async fn says_which_field_is_wrong(
        #[case] field: &str,
        #[case] change: fn(&mut MaintenanceInput),
    ) {
        let it = shop().await;
        let mut input = it.input(60, 120);
        change(&mut input);
        assert_eq!(
            refused(it.save(input).await).await,
            (422, field.to_string())
        );
    }

    /// Another customer's monitor, tag or page is not there (FR-003).
    #[tokio::test]
    async fn only_the_customers_own() {
        let it = shop().await;
        for change in [
            |i: &mut MaintenanceInput| i.monitor_ids.push(999),
            |i: &mut MaintenanceInput| i.tag_names.push("없는 태그".into()),
            |i: &mut MaintenanceInput| i.page_ids.push(999),
            |i: &mut MaintenanceInput| i.customer_id = 999,
        ] {
            let mut input = it.input(60, 120);
            change(&mut input);
            assert_eq!(refused(it.save(input).await).await.0, 404);
        }
    }

    /// 확인 기준 of FR-033, and what a visitor may read: only services of the page, by their names
    /// there, and nothing of the others.
    #[tokio::test]
    async fn a_page_tells_of_it_before_during_and_after() {
        let it = shop().await;
        let three_days = 3 * 24 * 60;
        let mut far = it.input(three_days, three_days + 60);
        far.description = Some("접속할 수 없습니다.".to_string());
        let saved = it.save(far).await.unwrap();
        assert_eq!(
            (saved.title.as_str(), saved.starts),
            ("서버 점검", wall(three_days))
        );
        let mut later = it.input(9 * 24 * 60, 9 * 24 * 60 + 60);
        later.title = "아직 이른 점검".to_string();
        it.save(later).await.unwrap();

        let before = it.public().await;
        assert_eq!(before.maintenances.len(), 1, "7 days ahead, not 9");
        let shown = &before.maintenances[0];
        assert!(!shown.going_on);
        assert_eq!(shown.targets, ["위키"]);
        assert_eq!(shown.description.as_deref(), Some("접속할 수 없습니다."));
        let text = serde_json::to_string(&before).unwrap();
        assert!(!text.contains("야간 백업") && !text.contains("10.0.0.7"));
        assert_eq!(before.overall, PublicState::Operational);
        // The editor's preview: by id, for the names it has not saved yet.
        let q = Query(PublicQuery {
            offset_minutes: None,
        });
        let drawn = preview(State(it.state.clone()), Path(it.page), q)
            .await
            .unwrap()
            .0;
        let ids: HashSet<&String> = drawn.maintenances[0].targets.iter().collect();
        assert_eq!(ids, it.monitors.map(|id| id.to_string()).iter().collect());
        assert!(drawn.past_maintenances.is_empty());

        // Only one that is not on the page: no 대상, and no word of it.
        let mut hidden = it.input(-1, 60);
        hidden.title = "내부 작업".to_string();
        hidden.monitor_ids = vec![it.monitors[1]];
        it.save(hidden).await.unwrap();
        let during = it.public().await;
        let going = &during.maintenances[0];
        assert!(going.going_on && going.targets.is_empty());
        assert_eq!(during.overall, PublicState::Operational);
        assert!(
            !serde_json::to_string(&during)
                .unwrap()
                .contains("야간 백업")
        );

        let turn = it.lists().await.running[0].id;
        let _ = end(State(it.state.clone()), Path(turn)).await.unwrap();
        let after = it.public().await;
        assert_eq!(after.maintenances.len(), 1);
        assert_eq!(after.past_maintenances.len(), 1);
        assert_eq!(after.past_maintenances[0].title, "내부 작업");
        assert!(after.past_maintenances[0].ended_at < after.past_maintenances[0].planned_end);
    }

    /// 검수 19:42: while a turn goes on, a visitor does not see the next one of the same 점검.
    #[tokio::test]
    async fn a_page_tells_of_the_next_turn_once_this_one_is_over() {
        let it = shop().await;
        // A zone in which it is noon or so: the turn does not cross midnight.
        let now = Utc::now();
        let west = i64::from(chrono::Timelike::hour(&now)) - 12;
        let mut every_day = it.input(0, 0);
        every_day.title = "매일 점검".to_string();
        every_day.timezone = match west {
            0 => "Etc/GMT".to_string(),
            _ => format!("Etc/GMT{west:+}"),
        };
        let there = now - Duration::hours(west) - Duration::minutes(1);
        every_day.repeat = weekly(&[1, 2, 3, 4, 5, 6, 7]).map(|r| Repeat {
            at: there.format("%H:%M").to_string(),
            ..r
        });
        let daily = it.save(every_day).await.unwrap();
        assert!(it.lists().await.running.is_empty(), "its time was past");
        // As if saved an hour ago.
        maintenance::ActiveModel {
            id: Set(daily.id),
            created_at: Set((now - Duration::hours(1)).fixed_offset()),
            ..Default::default()
        }
        .update(&it.state.db)
        .await
        .unwrap();
        begin_due(&it.state).await.unwrap();
        let mut other = it.input(600, 660);
        other.title = "다른 점검".to_string();
        it.save(other).await.unwrap();
        let told = async || -> Vec<(String, bool)> {
            let page = it.public().await;
            page.maintenances
                .into_iter()
                .map(|m| (m.title, m.going_on))
                .collect()
        };
        let row = |title: &str, going_on| (title.to_string(), going_on);
        assert_eq!(
            told().await,
            [row("매일 점검", true), row("다른 점검", false)]
        );
        // The admin sees both of it.
        let lists = it.lists().await;
        assert_eq!((lists.upcoming.len(), lists.running.len()), (2, 1));

        let turn = lists.running[0].id;
        let _ = end(State(it.state.clone()), Path(turn)).await.unwrap();
        assert_eq!(
            told().await,
            [row("다른 점검", false), row("매일 점검", false)]
        );
    }

    #[tokio::test]
    async fn from_the_form_to_ended() {
        let it = shop().await;
        let going = it.save(it.input(-1, 60)).await.unwrap();
        assert_eq!(it.status(it.monitors[0]).await, MonitorStatus::Maintenance);
        let mut other = it.input(-1, 90);
        other.monitor_ids = vec![it.monitors[0]];
        it.save(other).await.unwrap();
        it.save(it.input(600, 660)).await.unwrap();

        let lists = it.lists().await;
        let count = (lists.upcoming.len(), lists.running.len(), lists.ended.len());
        assert_eq!(count, (1, 2, 0));
        let first = &lists.running[0];
        assert_eq!(first.maintenance_id, going.id);
        let still = first.still.as_ref().unwrap();
        assert_eq!(still.targets, ["사내 위키(내부 10.0.0.7)"]);
        assert_eq!(still.ends_at, lists.running[1].ends_at);
        assert_eq!(first.targets, ["사내 위키(내부 10.0.0.7)", "야간 백업"]);
        assert_eq!(first.pages, ["서비스 상태"]);

        let Json(longer) = extend(State(it.state.clone()), Path(first.id))
            .await
            .unwrap();
        assert_eq!(longer.ends_at, first.ends_at + Duration::minutes(30));
        let _ = end(State(it.state.clone()), Path(first.id)).await.unwrap();
        // The other goes on for the first of them.
        assert_eq!(it.status(it.monitors[0]).await, MonitorStatus::Maintenance);
        assert_eq!(it.status(it.monitors[1]).await, MonitorStatus::Pending);
        let lists = it.lists().await;
        assert_eq!((lists.running.len(), lists.ended.len()), (1, 1));
        assert!(lists.running[0].still.is_none());
        for over in [
            extend(State(it.state.clone()), Path(first.id))
                .await
                .map(|_| ()),
            end(State(it.state.clone()), Path(first.id))
                .await
                .map(|_| ()),
        ] {
            assert_eq!(refused(over).await, (409, "maintenance_over".to_string()));
        }
        // Over: neither read for a change, nor cancelled.
        let gone = get(State(it.state.clone()), Path(going.id)).await;
        assert_eq!(refused(gone).await.0, 404);
        assert_eq!(
            refused(cancel(State(it.state.clone()), Path(going.id)).await)
                .await
                .0,
            404
        );
    }

    /// SCR-10-8: 한 번 changes at once, its start stays.
    #[tokio::test]
    async fn once_is_changed_while_it_goes_on() {
        let it = shop().await;
        let saved = it.save(it.input(-1, 60)).await.unwrap();
        let mut input = it.input(-500, 120);
        input.title = "길어진 점검".to_string();
        input.monitor_ids = vec![it.monitors[0]];
        let changed = it.change(saved.id, input).await.unwrap();
        assert_eq!(changed.starts, saved.starts);
        assert!(changed.running_until.is_some());
        let running = it.lists().await.running;
        assert_eq!(running[0].title, "길어진 점검");
        assert_eq!(running[0].targets.len(), 1);
        assert_eq!(it.status(it.monitors[1]).await, MonitorStatus::Pending);
        let past = it.change(saved.id, it.input(-1, -1)).await;
        assert_eq!(refused(past).await, (422, "ends".to_string()));
        let mut repeats = it.input(-1, 60);
        repeats.repeat = weekly(&[7]);
        assert_eq!(refused(it.change(saved.id, repeats).await).await.0, 409);
    }

    #[tokio::test]
    async fn by_tag_counts_what_has_it_now() {
        let it = shop().await;
        let label = tag::ActiveModel {
            customer_id: Set(it.customer),
            name: Set("운영".to_string()),
            created_at: Set(Utc::now().fixed_offset()),
            ..Default::default()
        }
        .insert(&it.state.db)
        .await
        .unwrap();
        let mut input = it.input(60, 120);
        input.by_tag = true;
        input.tag_names = vec![label.name.clone()];
        let saved = it.save(input).await.unwrap();
        // Not kept beside the tags.
        assert_eq!((saved.monitor_ids.len(), saved.tag_names.len()), (0, 1));
        assert!(it.lists().await.upcoming[0].targets.is_empty());
        assert!(it.public().await.maintenances[0].targets.is_empty());
        monitor_tag::ActiveModel {
            monitor_id: Set(it.monitors[0]),
            tag_id: Set(label.id),
        }
        .insert(&it.state.db)
        .await
        .unwrap();
        let next = &it.lists().await.upcoming[0];
        assert_eq!(
            (next.targets.len(), next.tags.as_slice()),
            (1, ["운영".to_string()].as_slice())
        );
        assert_eq!(it.public().await.maintenances[0].targets, ["위키"]);
    }

    #[tokio::test]
    async fn the_plan_of_a_repeating_one() {
        let it = shop().await;
        let mut input = it.input(0, 0);
        input.repeat = weekly(&[1, 2, 3, 4, 5, 6, 7]);
        let ask = async |schedule: MaintenanceInput, id| {
            let asked = Validated(Json(PlanInput { id, schedule }));
            plan(State(it.state.clone()), asked).await.unwrap().0
        };
        let first = ask(it.input(0, 0), None).await;
        assert!(
            first.turns.is_empty() && first.overlap.is_none(),
            "not filled in yet"
        );
        let mut skipping = it.input(0, 0);
        let day = ask(input, None).await.turns[1].day;
        skipping.repeat = weekly(&[1, 2, 3, 4, 5, 6, 7]).map(|r| Repeat {
            skipped: vec![day],
            ..r
        });
        let planned = ask(skipping, None).await;
        let out: Vec<bool> = planned.turns.iter().map(|t| t.skipped).collect();
        assert_eq!(out, [false, true, false, false, false]);

        let mut every_day = it.input(0, 0);
        every_day.title = "야간 점검".to_string();
        every_day.repeat = weekly(&[1, 2, 3, 4, 5, 6, 7]);
        let saved = it.save(every_day).await.unwrap();
        let mut sunday = it.input(0, 0);
        sunday.repeat = weekly(&[7]);
        let met = ask(sunday, None).await.overlap.unwrap();
        assert_eq!(met.title, "야간 점검");
        assert_eq!(met.targets.len(), 2);
        let mut same = it.input(0, 0);
        same.repeat = weekly(&[7]);
        assert!(
            ask(same, Some(saved.id)).await.overlap.is_none(),
            "not itself"
        );

        let _ = cancel(State(it.state.clone()), Path(saved.id))
            .await
            .unwrap();
        assert!(it.lists().await.upcoming.is_empty());
    }

    impl Shop {
        /// What a 점검 from and to these minutes from now would be told it meets.
        async fn meets(
            &self,
            from: i64,
            to: i64,
            change: impl FnOnce(&mut MaintenanceInput),
        ) -> Option<Overlap> {
            let mut schedule = self.input(from, to);
            change(&mut schedule);
            let asked = Validated(Json(PlanInput { id: None, schedule }));
            plan(State(self.state.clone()), asked)
                .await
                .unwrap()
                .0
                .overlap
        }

        /// Gives a monitor a tag of this name, taking the tag off the others.
        async fn label(&self, name: &str, monitor_id: i32) {
            let db = &self.state.db;
            let found = tag::Entity::find()
                .filter(tag::Column::Name.eq(name))
                .one(db)
                .await
                .unwrap();
            let id = match found {
                Some(t) => t.id,
                None => {
                    tag::ActiveModel {
                        customer_id: Set(self.customer),
                        name: Set(name.to_string()),
                        created_at: Set(Utc::now().fixed_offset()),
                        ..Default::default()
                    }
                    .insert(db)
                    .await
                    .unwrap()
                    .id
                }
            };
            monitor_tag::Entity::delete_many()
                .filter(monitor_tag::Column::TagId.eq(id))
                .exec(db)
                .await
                .unwrap();
            monitor_tag::ActiveModel {
                monitor_id: Set(monitor_id),
                tag_id: Set(id),
            }
            .insert(db)
            .await
            .unwrap();
        }
    }

    #[tokio::test]
    async fn it_meets_only_what_is_for_the_same_monitors() {
        let it = shop().await;
        let [wiki, backup] = it.monitors;
        let mut other = it.input(120, 180);
        other.title = "서버 이전 점검".to_string();
        other.monitor_ids = vec![wiki];
        it.save(other).await.unwrap();

        assert!(
            it.meets(130, 140, |i| i.monitor_ids = vec![])
                .await
                .is_none()
        );
        assert!(
            it.meets(130, 140, |i| i.monitor_ids = vec![backup])
                .await
                .is_none()
        );
        assert!(it.meets(200, 260, |_| {}).await.is_none(), "another time");
        let met = it.meets(130, 140, |_| {}).await.unwrap();
        assert_eq!(met.title, "서버 이전 점검");
        assert_eq!(met.targets, ["사내 위키(내부 10.0.0.7)"]);

        // Of several, the one met first: tomorrow's before that of the week after.
        let day = 24 * 60;
        for (title, days) in [("다음 주 점검", 8), ("내일 점검", 1)] {
            let mut another = it.input(days * day, days * day + 60);
            another.title = title.to_string();
            it.save(another).await.unwrap();
        }
        let met = it
            .meets(0, 0, |i| {
                i.repeat = weekly(&[1, 2, 3, 4, 5, 6, 7]).map(|r| Repeat {
                    length_minutes: 1440,
                    ..r
                });
            })
            .await
            .unwrap();
        assert_ne!(met.title, "다음 주 점검");
    }

    #[tokio::test]
    async fn by_tag_it_meets_what_has_the_tags_now_and_a_turn_what_it_began_with() {
        let it = shop().await;
        let [wiki, backup] = it.monitors;
        it.label("운영", wiki).await;
        it.label("외부", wiki).await;
        let by = |name: &str| {
            let name = name.to_string();
            move |i: &mut MaintenanceInput| {
                i.by_tag = true;
                i.monitor_ids = vec![];
                i.tag_names = vec![name];
            }
        };
        for (from, to) in [(-1, 60), (120, 180)] {
            let mut other = it.input(from, to);
            by("운영")(&mut other);
            it.save(other).await.unwrap();
        }
        // Two tags, one monitor with both.
        assert!(it.meets(130, 140, by("외부")).await.is_some());
        assert!(it.meets(30, 40, by("외부")).await.is_some());

        // Moved to another monitor: the one to come follows, the turn going on does not.
        it.label("운영", backup).await;
        assert!(it.meets(130, 140, by("외부")).await.is_none());
        assert!(it.meets(30, 40, by("외부")).await.is_some());
        assert!(
            it.meets(30, 40, |i| i.monitor_ids = vec![backup])
                .await
                .is_none()
        );
        assert!(
            it.meets(130, 140, |i| i.monitor_ids = vec![backup])
                .await
                .is_some()
        );
        assert!(it.meets(130, 140, by("없는 태그")).await.is_none());
    }
}
