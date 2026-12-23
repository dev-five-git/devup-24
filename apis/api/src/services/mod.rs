//! Query helpers shared by routes (kept out of src/routes so vespera does not mount them).

pub mod address_lock;
pub mod api_keys;
pub mod api_requests;
pub mod cleanup;
pub mod config_file;
pub mod day_counts;
pub mod domain_state;
pub mod headers;
pub mod incidents;
pub mod login_log;
pub mod maintenance;
pub mod page_domain;
pub mod page_door;
pub mod recurrence;
pub mod secrets;
pub mod settings;
pub mod stats;
pub mod summaries;
pub mod two_factor;
pub mod unknown_names;
pub mod update;

use std::collections::HashMap;

use chrono::{DateTime, Duration, Utc};
use sea_orm::sea_query::{Expr, Func, SimpleExpr};
use sea_orm::{
    ColumnTrait, ConnectionTrait, DbErr, EntityTrait, QueryFilter, QueryOrder, QuerySelect,
};
use serde::Serialize;
use vespera::Schema;

use crate::engine::check::{HEARTBEAT_FAILED, HEARTBEAT_RECEIVED};
use crate::models::monitor::{self, MonitorStatus};
use crate::models::{check_result, monitor_tag, status_page, status_page_monitor, tag};
use sea_orm::ActiveEnum;

#[derive(Debug, Clone, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct RecentCheck {
    pub ok: bool,
    pub checked_at: DateTime<Utc>,
    /// Monitor status right after the check: a failure while still pending is drawn
    /// status/pending/bar, from the confirmed outage on status/down/bar. null on old checks.
    pub status: Option<MonitorStatus>,
    pub latency_ms: Option<i32>,
    pub message: Option<String>,
}

/// The page a notice about the monitor goes on from its own screen and an outage's (04-2, 06-2): the
/// first published one showing it, or else the first of the others (명세 31:50742).
pub async fn page_for_notice<C: ConnectionTrait>(
    db: &C,
    monitor_id: i32,
) -> Result<Option<i32>, DbErr> {
    status_page_monitor::Entity::find()
        .select_only()
        .column(status_page_monitor::Column::StatusPageId)
        .inner_join(status_page::Entity)
        .filter(status_page_monitor::Column::MonitorId.eq(monitor_id))
        .order_by_desc(status_page::Column::IsPublished)
        .order_by_asc(status_page_monitor::Column::StatusPageId)
        .into_tuple()
        .one(db)
        .await
}

/// Percentage of successful checks since a point in time, excluding maintenance.
/// None when there were no checks.
pub async fn uptime<C: ConnectionTrait>(
    db: &C,
    monitor_id: i32,
    since: DateTime<Utc>,
) -> Result<Option<f64>, DbErr> {
    let rows: Vec<(bool, i64)> = check_result::Entity::find()
        .select_only()
        .column(check_result::Column::Ok)
        .column_as(
            SimpleExpr::from(Func::count(Expr::col(check_result::Column::Id))),
            "n",
        )
        .filter(check_result::Column::MonitorId.eq(monitor_id))
        .filter(check_result::Column::CheckedAt.gte(since.fixed_offset()))
        .filter(check_result::Column::InMaintenance.eq(false))
        .group_by(check_result::Column::Ok)
        .into_tuple()
        .all(db)
        .await?;
    Ok(uptime_percent(&rows))
}

pub fn uptime_percent(rows: &[(bool, i64)]) -> Option<f64> {
    let total: i64 = rows.iter().map(|(_, n)| n).sum();
    if total == 0 {
        return None;
    }
    let ok: i64 = rows.iter().filter(|(ok, _)| *ok).map(|(_, n)| n).sum();
    // Two decimals (wireframe SCR-03 화면 설명 8).
    Some(((ok as f64) * 10000.0 / (total as f64)).floor() / 100.0)
}

pub async fn uptime_24h<C: ConnectionTrait>(db: &C, monitor_id: i32) -> Result<Option<f64>, DbErr> {
    uptime(db, monitor_id, Utc::now() - Duration::hours(24)).await
}

pub async fn recent_checks<C: ConnectionTrait>(
    db: &C,
    monitor_id: i32,
    limit: u64,
) -> Result<Vec<RecentCheck>, DbErr> {
    let mut rows = check_result::Entity::find()
        .filter(check_result::Column::MonitorId.eq(monitor_id))
        .order_by_desc(check_result::Column::CheckedAt)
        .limit(limit)
        .all(db)
        .await?;
    rows.reverse();
    Ok(rows
        .into_iter()
        .map(|r| RecentCheck {
            ok: r.ok,
            checked_at: r.checked_at.with_timezone(&Utc),
            status: r
                .status
                .and_then(|s| MonitorStatus::try_from_value(&s).ok()),
            latency_ms: r.latency_ms,
            message: r.message,
        })
        .collect())
}

/// When a batch job last called its push URL (check records written by a push).
pub async fn last_signal_at<C: ConnectionTrait>(
    db: &C,
    monitor_id: i32,
) -> Result<Option<DateTime<Utc>>, DbErr> {
    Ok(check_result::Entity::find()
        .filter(check_result::Column::MonitorId.eq(monitor_id))
        .filter(check_result::Column::Ok.eq(true))
        .filter(check_result::Column::Message.eq(HEARTBEAT_RECEIVED))
        .order_by_desc(check_result::Column::CheckedAt)
        .one(db)
        .await?
        .map(|r| r.checked_at.with_timezone(&Utc)))
}

/// When the batch job last pushed, success or reported failure (1-second duplicate guard).
pub async fn last_push_at<C: ConnectionTrait>(
    db: &C,
    monitor_id: i32,
) -> Result<Option<DateTime<Utc>>, DbErr> {
    Ok(check_result::Entity::find()
        .filter(check_result::Column::MonitorId.eq(monitor_id))
        .filter(check_result::Column::Message.is_in([HEARTBEAT_RECEIVED, HEARTBEAT_FAILED]))
        .order_by_desc(check_result::Column::CheckedAt)
        .one(db)
        .await?
        .map(|r| r.checked_at.with_timezone(&Utc)))
}

/// Tag names for each monitor id.
pub async fn tags_by_monitor<C: ConnectionTrait>(
    db: &C,
    monitor_ids: &[i32],
) -> Result<HashMap<i32, Vec<String>>, DbErr> {
    let mut out: HashMap<i32, Vec<String>> = HashMap::new();
    if monitor_ids.is_empty() {
        return Ok(out);
    }
    let links = monitor_tag::Entity::find()
        .filter(monitor_tag::Column::MonitorId.is_in(monitor_ids.to_vec()))
        .all(db)
        .await?;
    let tag_ids: Vec<i32> = links.iter().map(|l| l.tag_id).collect();
    if tag_ids.is_empty() {
        return Ok(out);
    }
    let names: HashMap<i32, String> = tag::Entity::find()
        .filter(tag::Column::Id.is_in(tag_ids))
        .all(db)
        .await?
        .into_iter()
        .map(|t| (t.id, t.name))
        .collect();
    for l in links {
        if let Some(n) = names.get(&l.tag_id) {
            out.entry(l.monitor_id).or_default().push(n.clone());
        }
    }
    for v in out.values_mut() {
        v.sort();
    }
    Ok(out)
}

/// Dashboard order: problems first (SCR-03 화면 설명 5), 확인 멈춤 after 장애, then name.
pub fn rank(m: &monitor::Model) -> u8 {
    if headers::stops_checks(m) {
        return 1;
    }
    match status_rank(&m.status) {
        0 => 0,
        n => n + 1,
    }
}

fn status_rank(s: &MonitorStatus) -> u8 {
    match s {
        MonitorStatus::Down => 0,
        MonitorStatus::Pending => 1,
        MonitorStatus::Maintenance => 2,
        MonitorStatus::Up => 3,
        MonitorStatus::Paused => 4,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn uptime_rounds_down_to_two_decimals() {
        assert_eq!(uptime_percent(&[]), None);
        assert_eq!(uptime_percent(&[(true, 10)]), Some(100.0));
        assert_eq!(uptime_percent(&[(true, 1439), (false, 1)]), Some(99.93));
        assert_eq!(uptime_percent(&[(false, 3)]), Some(0.0));
        assert_eq!(uptime_percent(&[(true, 2), (false, 1)]), Some(66.66));
    }

    #[tokio::test]
    async fn stopped_checks_come_after_the_outages() {
        let m = summaries::testing::monitor(&summaries::testing::db().await).await;
        let ranked = |status, lost: bool| {
            rank(&monitor::Model {
                status,
                request_headers: lost.then(|| serde_json::json!({ "Cookie": "enc:v1:AAAA" })),
                ..m.clone()
            })
        };
        let order = [
            ranked(MonitorStatus::Down, false),
            ranked(MonitorStatus::Down, true),
            ranked(MonitorStatus::Pending, false),
            ranked(MonitorStatus::Maintenance, false),
            ranked(MonitorStatus::Up, false),
            ranked(MonitorStatus::Paused, true),
        ];
        assert!(order.is_sorted_by(|a, b| a < b), "{order:?}");
        assert_eq!(ranked(MonitorStatus::Up, true), order[1]);
    }

    #[test]
    fn problems_sort_first() {
        let mut v = [
            MonitorStatus::Up,
            MonitorStatus::Paused,
            MonitorStatus::Down,
            MonitorStatus::Pending,
        ];
        v.sort_by_key(status_rank);
        assert_eq!(
            v,
            [
                MonitorStatus::Down,
                MonitorStatus::Pending,
                MonitorStatus::Up,
                MonitorStatus::Paused
            ]
        );
    }
}
