//! Public status page data (SCR-09). No session; only published pages, no targets or raw errors.

use std::collections::{BTreeMap, HashMap};

use chrono::{DateTime, Duration, FixedOffset, NaiveDate, Utc};
use sea_orm::{
    ColumnTrait, ConnectionTrait, DbBackend, EntityTrait, QueryFilter, QueryOrder, Statement,
};
use serde::Serialize;
use vespera::Schema;
use vespera::axum::Json;
use vespera::axum::extract::{Path, State};
use vespera::axum::http::{HeaderValue, header};
use vespera::axum::response::{IntoResponse, Response};

use base64::Engine;
use base64::engine::general_purpose::STANDARD;

use crate::error::{ApiError, ApiResult};
use crate::models::monitor::{self, MonitorStatus};
use crate::models::{status_page, status_page_monitor, uploaded_file};
use crate::routes::api::status_pages::{NoticeItem, notices_for};
use crate::services::settings;
use crate::utils::AppState;

const DAYS: i64 = 90;
/// Day boundaries follow KST until a time-zone setting exists.
const OFFSET_HOURS: i32 = 9;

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
    pub overall: PublicState,
    pub updated_at: DateTime<Utc>,
    pub monitors: Vec<PublicMonitor>,
    /// Unresolved notices, newest first.
    pub active_notices: Vec<NoticeItem>,
    /// Resolved notices from the last 14 days.
    pub past_notices: Vec<NoticeItem>,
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
) -> Result<Vec<(i32, String, bool, i64)>, sea_orm::DbErr> {
    if ids.is_empty() {
        return Ok(vec![]);
    }
    let backend = db.get_database_backend();
    let list = ids.iter().map(i32::to_string).collect::<Vec<_>>().join(",");
    let day = match backend {
        DbBackend::Postgres => format!(
            "to_char(checked_at AT TIME ZONE 'UTC' + interval '{OFFSET_HOURS} hours', 'YYYY-MM-DD')"
        ),
        _ => format!("substr(datetime(checked_at, '+{OFFSET_HOURS} hours'), 1, 10)"),
    };
    let sql = format!(
        "SELECT monitor_id, {day} AS day, ok, COUNT(*) AS n FROM check_result \
         WHERE monitor_id IN ({list}) AND checked_at >= $1 AND in_maintenance = $2 \
         GROUP BY monitor_id, {day}, ok"
    );
    let sql = if backend == DbBackend::Postgres {
        sql
    } else {
        sql.replace("$1", "?").replace("$2", "?")
    };
    let rows = db
        .query_all_raw(Statement::from_sql_and_values(
            backend,
            sql,
            [since.fixed_offset().into(), false.into()],
        ))
        .await?;
    rows.into_iter()
        .map(|r| {
            Ok((
                r.try_get::<i32>("", "monitor_id")?,
                r.try_get::<String>("", "day")?,
                r.try_get::<bool>("", "ok")?,
                r.try_get::<i64>("", "n")?,
            ))
        })
        .collect()
}

pub fn bars(rows: &[(String, bool, i64)], today: NaiveDate) -> (Vec<DayBar>, Option<f64>) {
    let mut per_day: BTreeMap<String, (i64, i64)> = BTreeMap::new();
    for (day, ok, n) in rows {
        let e = per_day.entry(day.clone()).or_insert((0, 0));
        e.1 += n;
        if *ok {
            e.0 += n;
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
        out.push(DayBar { date, uptime });
    }
    (out, (total_all > 0).then(|| pct(ok_all, total_all)))
}

#[vespera::route(get, path = "/status/{slug}", tags = ["public"], error_status = [404])]
pub async fn status_page(
    State(state): State<AppState>,
    Path(slug): Path<String>,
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
    let monitors: HashMap<i32, monitor::Model> = if ids.is_empty() {
        HashMap::new()
    } else {
        monitor::Entity::find()
            .filter(monitor::Column::Id.is_in(ids.clone()))
            .all(&state.db)
            .await?
            .into_iter()
            .map(|m| (m.id, m))
            .collect()
    };
    let now = Utc::now();
    let offset = FixedOffset::east_opt(OFFSET_HOURS * 3600).expect("valid offset");
    let today = now.with_timezone(&offset).date_naive();
    let since = (today - Duration::days(DAYS - 1))
        .and_hms_opt(0, 0, 0)
        .and_then(|d| d.and_local_timezone(offset).single())
        .map(|d| d.with_timezone(&Utc))
        .unwrap_or(now - Duration::days(DAYS));
    let mut by_monitor: HashMap<i32, Vec<(String, bool, i64)>> = HashMap::new();
    for (mid, day, ok, n) in daily(&state.db, &ids, since).await? {
        by_monitor.entry(mid).or_default().push((day, ok, n));
    }
    let mut out = Vec::new();
    for l in links {
        let Some(m) = monitors.get(&l.monitor_id) else {
            continue;
        };
        let (days, uptime90d) = bars(
            by_monitor.get(&m.id).map(Vec::as_slice).unwrap_or(&[]),
            today,
        );
        out.push(PublicMonitor {
            name: l.display_name.unwrap_or_else(|| m.name.clone()),
            group_name: l.group_name,
            state: public_state(&m.status),
            uptime90d,
            days,
        });
    }
    let states: Vec<PublicState> = out.iter().map(|m| m.state.clone()).collect();
    let all = notices_for(&state.db, page.id, None).await?;
    let cutoff = now - Duration::days(14);
    let (active, past): (Vec<_>, Vec<_>) = all.into_iter().partition(|n| n.resolved_at.is_none());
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
        overall: overall(&states),
        updated_at: now,
        monitors: out,
        active_notices: active,
        past_notices: past
            .into_iter()
            .filter(|n| n.resolved_at.is_some_and(|r| r >= cutoff))
            .collect(),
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
        let rows = vec![
            ("2026-12-21".to_string(), true, 99),
            ("2026-12-21".to_string(), false, 1),
            ("2026-12-20".to_string(), true, 100),
        ];
        let (days, total) = bars(&rows, today);
        assert_eq!(days.len(), 90);
        assert_eq!(days.last().unwrap().date, today);
        assert_eq!(days.last().unwrap().uptime, Some(99.0));
        assert_eq!(days[88].uptime, Some(100.0));
        assert_eq!(days[0].uptime, None);
        assert_eq!(total, Some(99.5));
    }
}
