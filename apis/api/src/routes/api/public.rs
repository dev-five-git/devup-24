//! Public status page data (SCR-09). No session; only published pages, no targets or raw errors.

use std::collections::{BTreeMap, BTreeSet, HashMap};

use chrono::{DateTime, Duration, FixedOffset, NaiveDate, Utc};
use sea_orm::{
    ColumnTrait, ConnectionTrait, DbBackend, EntityTrait, QueryFilter, QueryOrder, Statement,
};
use serde::{Deserialize, Serialize};
use vespera::Schema;
use vespera::axum::Json;
use vespera::axum::extract::{Path, Query, State};
use vespera::axum::http::{HeaderValue, header};
use vespera::axum::response::{IntoResponse, Response};

use base64::Engine;
use base64::engine::general_purpose::STANDARD;

use crate::error::{ApiError, ApiResult};
use crate::models::monitor::{self, MonitorStatus};
use crate::models::status_notice::NoticeState;
use crate::models::{incident, status_page, status_page_monitor, uploaded_file};
use crate::routes::api::status_pages::{NoticeItem, NoticeUpdateItem, notices_for};
use crate::services::settings;
use crate::services::stats::{Span, outages_on};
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
}

pub fn public_state(s: &MonitorStatus) -> PublicState {
    match s {
        MonitorStatus::Down => PublicState::Outage,
        MonitorStatus::Maintenance => PublicState::Maintenance,
        // "확인 중" has not been confirmed as an outage and sends no alert yet.
        MonitorStatus::Up | MonitorStatus::Pending | MonitorStatus::Paused => {
            PublicState::Operational
        }
    }
}

pub fn overall(states: &[PublicState]) -> PublicState {
    let down = states.iter().filter(|s| **s == PublicState::Outage).count();
    if down > 0 && down == states.len() {
        PublicState::Outage
    } else if down > 0 {
        PublicState::Degraded
    } else if states.contains(&PublicState::Maintenance) {
        PublicState::Maintenance
    } else {
        PublicState::Operational
    }
}

/// (monitor_id, day, ok, count) rows for the last 90 local days, grouped in SQL.
async fn daily<C: ConnectionTrait>(
    db: &C,
    ids: &[i32],
    since: DateTime<Utc>,
    offset_minutes: i32,
) -> Result<Vec<(i32, DayCount)>, sea_orm::DbErr> {
    if ids.is_empty() {
        return Ok(vec![]);
    }
    let backend = db.get_database_backend();
    let list = ids.iter().map(i32::to_string).collect::<Vec<_>>().join(",");
    let day = match backend {
        DbBackend::Postgres => format!(
            "to_char(checked_at AT TIME ZONE 'UTC' + interval '{offset_minutes} minutes', 'YYYY-MM-DD')"
        ),
        _ => format!("substr(datetime(checked_at, '{offset_minutes:+} minutes'), 1, 10)"),
    };
    let sql = format!(
        "SELECT monitor_id, {day} AS day, ok, in_maintenance, COUNT(*) AS n FROM check_result \
         WHERE monitor_id IN ({list}) AND checked_at >= $1 \
         GROUP BY monitor_id, {day}, ok, in_maintenance"
    );
    let sql = if backend == DbBackend::Postgres {
        sql
    } else {
        sql.replace("$1", "?")
    };
    let rows = db
        .query_all_raw(Statement::from_sql_and_values(
            backend,
            sql,
            [since.fixed_offset().into()],
        ))
        .await?;
    rows.into_iter()
        .map(|r| {
            Ok((
                r.try_get::<i32>("", "monitor_id")?,
                DayCount {
                    day: r.try_get::<String>("", "day")?,
                    ok: r.try_get::<bool>("", "ok")?,
                    maintenance: r.try_get::<bool>("", "in_maintenance")?,
                    n: r.try_get::<i64>("", "n")?,
                },
            ))
        })
        .collect()
}

/// Checks of one local day with one result, counted in SQL.
#[derive(Debug, Clone)]
pub struct DayCount {
    pub day: String,
    pub ok: bool,
    pub maintenance: bool,
    pub n: i64,
}

pub fn bars(
    rows: &[DayCount],
    spans: &[Span],
    offset: FixedOffset,
    now: DateTime<Utc>,
) -> (Vec<DayBar>, Option<f64>) {
    let today = now.with_timezone(&offset).date_naive();
    let mut per_day: BTreeMap<String, (i64, i64)> = BTreeMap::new();
    let mut maintenance: BTreeSet<&str> = BTreeSet::new();
    for c in rows {
        // Checks in maintenance do not count for or against 가용률; they mark the day 점검.
        if c.maintenance {
            maintenance.insert(&c.day);
            continue;
        }
        let e = per_day.entry(c.day.clone()).or_insert((0, 0));
        e.1 += c.n;
        if c.ok {
            e.0 += c.n;
        }
    }
    let pct = |ok: i64, total: i64| ((ok as f64) * 10000.0 / (total as f64)).floor() / 100.0;
    let (mut ok_all, mut total_all) = (0, 0);
    let mut out = Vec::with_capacity(DAYS as usize);
    for back in (0..DAYS).rev() {
        let date = today - Duration::days(back);
        let key = date.format("%Y-%m-%d").to_string();
        let uptime = per_day.get(&key).filter(|(_, t)| *t > 0).map(|(ok, t)| {
            ok_all += ok;
            total_all += t;
            pct(*ok, *t)
        });
        let (incident_seconds, incidents) = outages_on(spans, date, offset, now);
        out.push(DayBar {
            date,
            uptime,
            maintenance: maintenance.contains(key.as_str()),
            incident_seconds,
            incidents,
        });
    }
    (out, (total_all > 0).then(|| pct(ok_all, total_all)))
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
    for (mid, count) in daily(db, &ids, since, offset_minutes).await? {
        by_monitor.entry(mid).or_default().push(count);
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
                    state: public_state(&m.status),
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

#[vespera::route(get, path = "/status/{slug}", tags = ["public"], error_status = [404])]
pub async fn status_page(
    State(state): State<AppState>,
    Path(slug): Path<String>,
    Query(q): Query<PublicQuery>,
) -> ApiResult<PublicStatusPage> {
    let page = status_page::Entity::find()
        .filter(status_page::Column::Slug.eq(slug))
        .filter(status_page::Column::IsPublished.eq(true))
        .one(&state.db)
        .await?
        .ok_or_else(|| ApiError::not_found("상태 페이지"))?;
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
    let now = Utc::now();
    let (offset_minutes, offset) = day_offset(q.offset_minutes)?;
    let mut history = histories(&state.db, &monitors, offset_minutes, offset, now).await?;
    let names: HashMap<i32, &str> = monitors.iter().map(|m| (m.id, m.name.as_str())).collect();
    let mut shown: HashMap<i32, String> = HashMap::new();
    let mut out = Vec::new();
    for l in links {
        let (Some(h), Some(own)) = (history.remove(&l.monitor_id), names.get(&l.monitor_id)) else {
            continue;
        };
        let name = l.display_name.unwrap_or_else(|| (*own).to_string());
        shown.insert(l.monitor_id, name.clone());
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
    let general: settings::General = settings::get(&state.db, settings::GENERAL_KEY)
        .await?
        .unwrap_or_default();
    Ok(Json(PublicStatusPage {
        title: page.title,
        description: page.description,
        logo_url: page.logo_url,
        logo_alt: page.logo_alt,
        footer: page.footer,
        language: page.language.unwrap_or_else(|| "ko".to_string()),
        timezone: page.timezone.unwrap_or(general.timezone),
        offset_minutes,
        overall: overall(&states),
        updated_at: now,
        monitors: out,
        active_notices,
        past_notices,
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

    #[test]
    fn overall_state_summarises_monitors() {
        use PublicState::*;
        assert_eq!(overall(&[]), Operational);
        assert_eq!(overall(&[Operational, Operational]), Operational);
        assert_eq!(overall(&[Operational, Outage]), Degraded);
        assert_eq!(overall(&[Outage, Outage]), Outage);
        assert_eq!(overall(&[Operational, Maintenance]), Maintenance);
    }

    #[test]
    fn pending_is_not_shown_as_outage() {
        assert_eq!(
            public_state(&MonitorStatus::Pending),
            PublicState::Operational
        );
        assert_eq!(public_state(&MonitorStatus::Down), PublicState::Outage);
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
        let count = |day: &str, ok: bool, maintenance: bool, n: i64| DayCount {
            day: day.to_string(),
            ok,
            maintenance,
            n,
        };
        let rows = vec![
            count("2026-12-21", true, false, 99),
            count("2026-12-21", false, false, 1),
            count("2026-12-20", true, false, 100),
            count("2026-12-20", false, true, 5),
        ];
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
