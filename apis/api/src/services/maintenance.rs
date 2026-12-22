//! 점검 일정 at work (FR-037, FR-038): turns begin and end by the clock. While one goes on its
//! targets are 점검 중: they are still checked, but nothing is judged an outage and no alert goes out.

use std::collections::HashSet;

use chrono::{DateTime, Duration, NaiveDate, Utc, Weekday};
use chrono_tz::Tz;
use sea_orm::sea_query::Expr;
use sea_orm::{
    ActiveModelTrait, ColumnTrait, ConnectionTrait, DatabaseConnection, DbErr, EntityTrait,
    IntoActiveModel, PaginatorTrait, QueryFilter, QueryOrder, QuerySelect, Set, TransactionTrait,
};

use crate::models::monitor::{self, MonitorStatus};
use crate::models::{
    maintenance, maintenance_monitor, maintenance_tag, maintenance_turn, maintenance_turn_monitor,
    monitor_tag,
};
use crate::services::incidents;
use crate::services::recurrence::{Turn, Weekly};

/// How long an ended turn is shown.
pub const KEPT_DAYS: i64 = 30;
/// How often the clock is looked at: a turn begins and ends at most this late.
const LOOK_SECS: u64 = 5;

pub fn zone(m: &maintenance::Model) -> Tz {
    m.timezone.parse().unwrap_or(Tz::UTC)
}

fn list<T: serde::de::DeserializeOwned>(json: Option<&serde_json::Value>) -> Vec<T> {
    json.and_then(|v| serde_json::from_value(v.clone()).ok())
        .unwrap_or_default()
}

/// The repeating part; None for 한 번.
pub fn weekly(m: &maintenance::Model) -> Option<Weekly> {
    Some(Weekly {
        days: list::<u8>(m.weekdays.as_ref())
            .into_iter()
            .filter_map(|d| Weekday::try_from(d.checked_sub(1)?).ok())
            .collect(),
        at: m.start_time.as_deref()?.parse().ok().or_else(|| {
            chrono::NaiveTime::parse_from_str(m.start_time.as_deref()?, "%H:%M").ok()
        })?,
        length: Duration::minutes(i64::from(m.length_minutes?)),
        from: m.repeat_from?,
        until: m.repeat_until,
        zone: zone(m),
    })
}

/// 이번만 건너뛰기.
pub fn skipped(m: &maintenance::Model) -> Vec<NaiveDate> {
    list(m.skipped.as_ref())
}

/// The turn of 한 번.
fn once(m: &maintenance::Model) -> Option<Turn> {
    let start = m.starts_at?.with_timezone(&Utc);
    Some(Turn {
        date: start.with_timezone(&zone(m)).date_naive(),
        start,
        end: m.ends_at?.with_timezone(&Utc),
    })
}

/// Up to `n` turns that have not ended at `now`, soonest first, without the skipped ones. 요일마다
/// begins with the first one after it was saved: no alert stops for a time that was past already.
pub fn turns(m: &maintenance::Model, now: DateTime<Utc>, n: usize) -> Vec<Turn> {
    if m.cancelled_at.is_some() {
        return Vec::new();
    }
    match weekly(m) {
        Some(weekly) => {
            let out = skipped(m);
            let saved = m.updated_at.unwrap_or(m.created_at);
            weekly
                .turns(now)
                .filter(|t| t.start >= saved && !out.contains(&t.date))
                .take(n)
                .collect()
        }
        None => once(m)
            .filter(|t| t.end > now)
            .into_iter()
            .take(n)
            .collect(),
    }
}

/// The monitors a turn beginning now is for. By tag: each with at least one of them.
pub async fn targets<C: ConnectionTrait>(
    db: &C,
    m: &maintenance::Model,
) -> Result<Vec<i32>, DbErr> {
    if !m.by_tag {
        return maintenance_monitor::Entity::find()
            .select_only()
            .column(maintenance_monitor::Column::MonitorId)
            .filter(maintenance_monitor::Column::MaintenanceId.eq(m.id))
            .into_tuple()
            .all(db)
            .await;
    }
    let tags: Vec<i32> = maintenance_tag::Entity::find()
        .select_only()
        .column(maintenance_tag::Column::TagId)
        .filter(maintenance_tag::Column::MaintenanceId.eq(m.id))
        .into_tuple()
        .all(db)
        .await?;
    tagged(db, tags).await
}

/// The monitors that have at least one of the tags now.
pub async fn tagged<C: ConnectionTrait>(db: &C, tags: Vec<i32>) -> Result<Vec<i32>, DbErr> {
    monitor_tag::Entity::find()
        .select_only()
        .column(monitor_tag::Column::MonitorId)
        .distinct()
        .filter(monitor_tag::Column::TagId.is_in(tags))
        .into_tuple()
        .all(db)
        .await
}

pub async fn of_turn<C: ConnectionTrait>(db: &C, turn_id: i32) -> Result<Vec<i32>, DbErr> {
    maintenance_turn_monitor::Entity::find()
        .select_only()
        .column(maintenance_turn_monitor::Column::MonitorId)
        .filter(maintenance_turn_monitor::Column::MaintenanceTurnId.eq(turn_id))
        .into_tuple()
        .all(db)
        .await
}

/// Those of `monitors` that a turn going on is for.
pub async fn covered<C: ConnectionTrait>(db: &C, monitors: &[i32]) -> Result<HashSet<i32>, DbErr> {
    let going: Vec<i32> = maintenance_turn::Entity::find()
        .select_only()
        .column(maintenance_turn::Column::Id)
        .filter(maintenance_turn::Column::EndedAt.is_null())
        .into_tuple()
        .all(db)
        .await?;
    let ids: Vec<i32> = maintenance_turn_monitor::Entity::find()
        .select_only()
        .column(maintenance_turn_monitor::Column::MonitorId)
        .filter(maintenance_turn_monitor::Column::MaintenanceTurnId.is_in(going))
        .filter(maintenance_turn_monitor::Column::MonitorId.is_in(monitors.to_vec()))
        .into_tuple()
        .all(db)
        .await?;
    Ok(ids.into_iter().collect())
}

/// Counted from the first again on both ends: what failed before says nothing about after.
fn turned(status: MonitorStatus, now: DateTime<Utc>) -> monitor::ActiveModel {
    monitor::ActiveModel {
        status: Set(status),
        consecutive_failures: Set(0),
        consecutive_successes: Set(0),
        updated_at: Set(Some(now.fixed_offset())),
        ..Default::default()
    }
}

async fn settle<C: ConnectionTrait>(db: &C, turn_id: i32, monitors: &[i32]) -> Result<(), DbErr> {
    if monitors.is_empty() {
        return Ok(());
    }
    maintenance_turn_monitor::Entity::insert_many(monitors.iter().map(|id| {
        maintenance_turn_monitor::ActiveModel {
            maintenance_turn_id: Set(turn_id),
            monitor_id: Set(*id),
        }
    }))
    .exec(db)
    .await?;
    Ok(())
}

/// 점검 중 from now on; an outage going on is closed (점검 시작으로 종료).
async fn take<C: ConnectionTrait>(
    db: &C,
    monitors: &[i32],
    now: DateTime<Utc>,
) -> Result<(), DbErr> {
    monitor::Entity::update_many()
        .set(turned(MonitorStatus::Maintenance, now))
        .filter(monitor::Column::Id.is_in(monitors.to_vec()))
        .filter(
            monitor::Column::Status.is_not_in([MonitorStatus::Paused, MonitorStatus::Maintenance]),
        )
        .exec(db)
        .await?;
    incidents::close_by_maintenance(db, monitors, now.fixed_offset()).await?;
    Ok(())
}

/// Judged again, except where a turn still goes on. Returns those it is over for.
async fn release<C: ConnectionTrait>(
    db: &C,
    mut monitors: Vec<i32>,
    now: DateTime<Utc>,
) -> Result<Vec<i32>, DbErr> {
    let still = covered(db, &monitors).await?;
    monitors.retain(|id| !still.contains(id));
    monitor::Entity::update_many()
        .set(turned(MonitorStatus::Pending, now))
        .filter(monitor::Column::Id.is_in(monitors.clone()))
        .filter(monitor::Column::Status.eq(MonitorStatus::Maintenance))
        .exec(db)
        .await?;
    Ok(monitors)
}

/// Writes the turn down with the targets of this moment; they stay until it ends, whatever
/// happens to the tags. A paused one stays paused, and is 점검 중 once resumed.
async fn begin(
    db: &DatabaseConnection,
    m: &maintenance::Model,
    turn: &Turn,
    now: DateTime<Utc>,
) -> Result<Vec<i32>, DbErr> {
    let txn = db.begin().await?;
    let monitors = targets(&txn, m).await?;
    let missed = turn.end <= now;
    let row = maintenance_turn::ActiveModel {
        maintenance_id: Set(m.id),
        day: Set(turn.date),
        title: Set(m.title.clone()),
        description: Set(m.description.clone()),
        starts_at: Set(turn.start.fixed_offset()),
        planned_end: Set(turn.end.fixed_offset()),
        ends_at: Set(turn.end.fixed_offset()),
        ended_at: Set(missed.then(|| turn.end.fixed_offset())),
        ..Default::default()
    }
    .insert(&txn)
    .await?;
    settle(&txn, row.id, &monitors).await?;
    if !missed {
        take(&txn, &monitors, now).await?;
    }
    txn.commit().await?;
    Ok(if missed { Vec::new() } else { monitors })
}

/// Ends a turn as of `at`. Its targets are judged again, except where another turn goes on.
/// None when it had ended already.
pub async fn finish(
    db: &DatabaseConnection,
    turn_id: i32,
    at: DateTime<Utc>,
) -> Result<Option<Vec<i32>>, DbErr> {
    let txn = db.begin().await?;
    let ended = maintenance_turn::Entity::update_many()
        .col_expr(
            maintenance_turn::Column::EndedAt,
            Expr::value(at.fixed_offset()),
        )
        .filter(maintenance_turn::Column::Id.eq(turn_id))
        .filter(maintenance_turn::Column::EndedAt.is_null())
        .exec(&txn)
        .await?
        .rows_affected;
    if ended == 0 {
        return Ok(None);
    }
    let monitors = of_turn(&txn, turn_id).await?;
    let monitors = release(&txn, monitors, Utc::now()).await?;
    txn.commit().await?;
    Ok(Some(monitors))
}

/// A 한 번 changed while it goes on (SCR-10-8): its words, its end and its targets, at once.
/// `monitors` is None when the choice was left as it was: what was settled stays, by tag too.
pub async fn amend(
    db: &DatabaseConnection,
    turn: maintenance_turn::Model,
    m: &maintenance::Model,
    monitors: Option<Vec<i32>>,
    now: DateTime<Utc>,
) -> Result<Vec<i32>, DbErr> {
    let txn = db.begin().await?;
    let id = turn.id;
    let ends_at = m.ends_at.unwrap_or(turn.ends_at);
    let mut am = turn.into_active_model();
    am.title = Set(m.title.clone());
    am.description = Set(m.description.clone());
    am.planned_end = Set(ends_at);
    am.ends_at = Set(ends_at);
    am.update(&txn).await?;
    let mut changed = Vec::new();
    if let Some(wanted) = monitors {
        let had = of_turn(&txn, id).await?;
        let gone: Vec<i32> = had
            .iter()
            .copied()
            .filter(|m| !wanted.contains(m))
            .collect();
        let new: Vec<i32> = wanted.into_iter().filter(|m| !had.contains(m)).collect();
        maintenance_turn_monitor::Entity::delete_many()
            .filter(maintenance_turn_monitor::Column::MaintenanceTurnId.eq(id))
            .filter(maintenance_turn_monitor::Column::MonitorId.is_in(gone.clone()))
            .exec(&txn)
            .await?;
        settle(&txn, id, &new).await?;
        take(&txn, &new, now).await?;
        changed = release(&txn, gone, now).await?;
        changed.extend(new);
    }
    txn.commit().await?;
    Ok(changed)
}

/// [30분 늘리기]: the new end, or None when it is over.
pub async fn extend(
    db: &DatabaseConnection,
    turn_id: i32,
    by: Duration,
) -> Result<Option<DateTime<Utc>>, DbErr> {
    let Some(turn) = maintenance_turn::Entity::find_by_id(turn_id)
        .filter(maintenance_turn::Column::EndedAt.is_null())
        .one(db)
        .await?
    else {
        return Ok(None);
    };
    let ends_at = turn.ends_at + by;
    let mut am = turn.into_active_model();
    am.ends_at = Set(ends_at);
    am.update(db).await?;
    Ok(Some(ends_at.with_timezone(&Utc)))
}

/// 취소: a schedule that never began leaves nothing behind. Otherwise its turns stay, the one
/// going on to its end.
pub async fn cancel(
    db: &DatabaseConnection,
    m: maintenance::Model,
    now: DateTime<Utc>,
) -> Result<(), DbErr> {
    let began = maintenance_turn::Entity::find()
        .filter(maintenance_turn::Column::MaintenanceId.eq(m.id))
        .count(db)
        .await?
        > 0;
    if !began {
        maintenance::Entity::delete_by_id(m.id).exec(db).await?;
        return Ok(());
    }
    let mut am = m.into_active_model();
    am.cancelled_at = Set(Some(now.fixed_offset()));
    am.update(db).await?;
    Ok(())
}

/// Ends and begins what is due at `now`, and returns the monitors to look at again. Ends first:
/// a turn that follows another at once closes no outage of the time between.
pub async fn step(db: &DatabaseConnection, now: DateTime<Utc>) -> Result<Vec<i32>, DbErr> {
    let mut changed = Vec::new();
    let due = maintenance_turn::Entity::find()
        .filter(maintenance_turn::Column::EndedAt.is_null())
        .filter(maintenance_turn::Column::EndsAt.lte(now.fixed_offset()))
        .all(db)
        .await?;
    for turn in due {
        // As planned, also when this server was off at that moment.
        let at = turn.ends_at.with_timezone(&Utc);
        changed.extend(finish(db, turn.id, at).await?.unwrap_or_default());
    }

    let schedules = maintenance::Entity::find()
        .filter(maintenance::Column::CancelledAt.is_null())
        .order_by_asc(maintenance::Column::Id)
        .all(db)
        .await?;
    for m in schedules {
        // 한 번 whose time passed while this server was off is written down too: it was announced.
        // A repeating one goes on with its next turn.
        let Some(turn) = turns(&m, now, 1)
            .into_iter()
            .next()
            .or_else(|| once(&m))
            .filter(|t| t.start <= now)
        else {
            continue;
        };
        // [지금 끝내기] before the planned end: it does not begin again.
        let began = maintenance_turn::Entity::find()
            .filter(maintenance_turn::Column::MaintenanceId.eq(m.id))
            .filter(maintenance_turn::Column::Day.eq(turn.date))
            .count(db)
            .await?
            > 0;
        if !began {
            changed.extend(begin(db, &m, &turn, now).await?);
        }
    }
    Ok(changed)
}

/// Ended turns are shown for 30 days, in 끝남 and in 지난 점검. A schedule none of whose turns are
/// left, and that has none to come, goes with the last of them.
pub async fn prune(db: &DatabaseConnection, now: DateTime<Utc>) -> Result<(), DbErr> {
    maintenance_turn::Entity::delete_many()
        .filter(
            maintenance_turn::Column::EndedAt.lt((now - Duration::days(KEPT_DAYS)).fixed_offset()),
        )
        .exec(db)
        .await?;
    let empty = maintenance::Entity::find()
        .left_join(maintenance_turn::Entity)
        .filter(maintenance_turn::Column::Id.is_null())
        .all(db)
        .await?;
    let over: Vec<i32> = empty
        .iter()
        .filter(|m| turns(m, now, 1).is_empty())
        .map(|m| m.id)
        .collect();
    maintenance::Entity::delete_many()
        .filter(maintenance::Column::Id.is_in(over))
        .exec(db)
        .await?;
    Ok(())
}

/// Follows the clock for as long as the server runs.
pub async fn run(db: DatabaseConnection, look_again: impl Fn(i32)) {
    let mut tick = tokio::time::interval(std::time::Duration::from_secs(LOOK_SECS));
    loop {
        tick.tick().await;
        match step(&db, Utc::now()).await {
            Ok(changed) => changed.into_iter().for_each(&look_again),
            Err(e) => say_err!("[점검] 시작과 끝을 처리하지 못했습니다: {e}"),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::{incident, tag};
    use crate::services::summaries::testing;
    use rstest::rstest;

    fn at(minutes: i64) -> DateTime<Utc> {
        "2026-12-26T18:00:00Z".parse::<DateTime<Utc>>().unwrap() + Duration::minutes(minutes)
    }

    /// 03:00~04:00 of 12/27 in Seoul, for these monitors.
    async fn planned(
        db: &DatabaseConnection,
        customer_id: i32,
        monitors: &[i32],
        change: impl FnOnce(&mut maintenance::ActiveModel),
    ) -> maintenance::Model {
        let mut am = maintenance::ActiveModel {
            customer_id: Set(customer_id),
            title: Set("서버 점검".to_string()),
            timezone: Set("Asia/Seoul".to_string()),
            starts_at: Set(Some(at(0).fixed_offset())),
            ends_at: Set(Some(at(60).fixed_offset())),
            by_tag: Set(false),
            notice_days: Set(7),
            created_at: Set(at(-600).fixed_offset()),
            ..Default::default()
        };
        change(&mut am);
        let m = am.insert(db).await.unwrap();
        for id in monitors {
            maintenance_monitor::ActiveModel {
                maintenance_id: Set(m.id),
                monitor_id: Set(*id),
            }
            .insert(db)
            .await
            .unwrap();
        }
        m
    }

    fn every_sunday(am: &mut maintenance::ActiveModel) {
        am.starts_at = Set(None);
        am.ends_at = Set(None);
        am.weekdays = Set(Some(serde_json::json!([7])));
        am.start_time = Set(Some("03:00".to_string()));
        am.length_minutes = Set(Some(60));
        am.repeat_from = Set("2026-12-22".parse().ok());
    }

    async fn status(db: &DatabaseConnection, id: i32) -> MonitorStatus {
        monitor::Entity::find_by_id(id)
            .one(db)
            .await
            .unwrap()
            .unwrap()
            .status
    }

    async fn set(db: &DatabaseConnection, m: &monitor::Model, status: MonitorStatus) {
        let mut am = m.clone().into_active_model();
        am.status = Set(status);
        am.consecutive_failures = Set(2);
        am.update(db).await.unwrap();
    }

    async fn all_turns(db: &DatabaseConnection) -> Vec<maintenance_turn::Model> {
        maintenance_turn::Entity::find()
            .order_by_asc(maintenance_turn::Column::Id)
            .all(db)
            .await
            .unwrap()
    }

    /// 확인 기준 of FR-037.
    #[tokio::test]
    async fn an_outage_closes_as_it_begins_and_failures_count_anew_as_it_ends() {
        let db = testing::db().await;
        let m = testing::monitor(&db).await;
        set(&db, &m, MonitorStatus::Down).await;
        incident::ActiveModel {
            monitor_id: Set(m.id),
            started_at: Set(at(-30).fixed_offset()),
            ..Default::default()
        }
        .insert(&db)
        .await
        .unwrap();
        planned(&db, m.customer_id, &[m.id], |_| {}).await;

        assert!(step(&db, at(-1)).await.unwrap().is_empty());
        assert_eq!(status(&db, m.id).await, MonitorStatus::Down);

        assert_eq!(step(&db, at(0)).await.unwrap(), [m.id]);
        assert_eq!(status(&db, m.id).await, MonitorStatus::Maintenance);
        let closed = incident::Entity::find().one(&db).await.unwrap().unwrap();
        assert_eq!(
            (
                closed.resolved_at,
                closed.closed_by_maintenance,
                closed.closed_by_pause
            ),
            (Some(at(0).fixed_offset()), Some(true), None)
        );
        assert!(step(&db, at(30)).await.unwrap().is_empty(), "once only");

        // The server was off at 04:00: it still ended then.
        assert_eq!(step(&db, at(90)).await.unwrap(), [m.id]);
        let after = monitor::Entity::find_by_id(m.id)
            .one(&db)
            .await
            .unwrap()
            .unwrap();
        assert_eq!(
            (after.status, after.consecutive_failures),
            (MonitorStatus::Pending, 0)
        );
        assert_eq!(
            all_turns(&db).await[0].ended_at,
            Some(at(60).fixed_offset())
        );
    }

    #[tokio::test]
    async fn two_that_overlap_last_until_the_later_ends() {
        let db = testing::db().await;
        let m = testing::monitor(&db).await;
        planned(&db, m.customer_id, &[m.id], |_| {}).await;
        planned(&db, m.customer_id, &[m.id], |am| {
            am.starts_at = Set(Some(at(30).fixed_offset()));
            am.ends_at = Set(Some(at(120).fixed_offset()));
        })
        .await;
        step(&db, at(0)).await.unwrap();
        step(&db, at(30)).await.unwrap();
        let first = all_turns(&db).await[0].id;
        assert_eq!(finish(&db, first, at(40)).await.unwrap(), Some(vec![]));
        assert_eq!(status(&db, m.id).await, MonitorStatus::Maintenance);
        assert_eq!(finish(&db, first, at(41)).await.unwrap(), None, "over");
        assert_eq!(step(&db, at(120)).await.unwrap(), [m.id]);
        assert_eq!(status(&db, m.id).await, MonitorStatus::Pending);
    }

    #[tokio::test]
    async fn one_ended_early_does_not_begin_again_and_one_extended_lasts_longer() {
        let db = testing::db().await;
        let m = testing::monitor(&db).await;
        planned(&db, m.customer_id, &[m.id], every_sunday).await;
        step(&db, at(0)).await.unwrap();
        let turn = all_turns(&db).await[0].clone();
        assert_eq!(turn.day.to_string(), "2026-12-27");
        assert_eq!(
            finish(&db, turn.id, at(20)).await.unwrap(),
            Some(vec![m.id])
        );
        assert!(step(&db, at(21)).await.unwrap().is_empty());
        assert!(
            extend(&db, turn.id, Duration::minutes(30))
                .await
                .unwrap()
                .is_none()
        );

        let week = 7 * 24 * 60;
        step(&db, at(week)).await.unwrap();
        let next = all_turns(&db).await[1].clone();
        assert_eq!(
            extend(&db, next.id, Duration::minutes(30)).await.unwrap(),
            Some(at(week + 90))
        );
        assert!(step(&db, at(week + 60)).await.unwrap().is_empty());
        assert_eq!(step(&db, at(week + 90)).await.unwrap(), [m.id]);
        let next = all_turns(&db).await[1].clone();
        assert_eq!(next.planned_end, at(week + 60).fixed_offset());
        assert_eq!(next.ended_at, Some(at(week + 90).fixed_offset()));
    }

    #[tokio::test]
    async fn a_paused_target_stays_paused_and_is_covered() {
        let db = testing::db().await;
        let m = testing::monitor(&db).await;
        set(&db, &m, MonitorStatus::Paused).await;
        planned(&db, m.customer_id, &[m.id], |_| {}).await;
        step(&db, at(0)).await.unwrap();
        assert_eq!(status(&db, m.id).await, MonitorStatus::Paused);
        assert!(covered(&db, &[m.id]).await.unwrap().contains(&m.id));
        step(&db, at(60)).await.unwrap();
        assert_eq!(status(&db, m.id).await, MonitorStatus::Paused);
        assert!(covered(&db, &[m.id]).await.unwrap().is_empty());
    }

    #[tokio::test]
    async fn targets_by_tag_are_settled_as_it_begins() {
        let db = testing::db().await;
        let a = testing::monitor(&db).await;
        let b = monitor::ActiveModel {
            customer_id: Set(a.customer_id),
            name: Set("사내 위키".to_string()),
            kind: Set(a.kind.clone()),
            status: Set(MonitorStatus::Up),
            created_at: Set(a.created_at),
            ..Default::default()
        }
        .insert(&db)
        .await
        .unwrap();
        let label = tag::ActiveModel {
            customer_id: Set(a.customer_id),
            name: Set("운영".to_string()),
            created_at: Set(at(-600).fixed_offset()),
            ..Default::default()
        }
        .insert(&db)
        .await
        .unwrap();
        let m = planned(&db, a.customer_id, &[], |am| am.by_tag = Set(true)).await;
        maintenance_tag::ActiveModel {
            maintenance_id: Set(m.id),
            tag_id: Set(label.id),
        }
        .insert(&db)
        .await
        .unwrap();
        let put = async |id: i32| {
            monitor_tag::ActiveModel {
                monitor_id: Set(id),
                tag_id: Set(label.id),
            }
            .insert(&db)
            .await
            .unwrap();
        };
        assert!(targets(&db, &m).await.unwrap().is_empty());
        put(a.id).await;
        assert_eq!(step(&db, at(0)).await.unwrap(), [a.id]);
        put(b.id).await;
        monitor_tag::Entity::delete_many()
            .filter(monitor_tag::Column::MonitorId.eq(a.id))
            .exec(&db)
            .await
            .unwrap();
        step(&db, at(10)).await.unwrap();
        assert_eq!(status(&db, a.id).await, MonitorStatus::Maintenance);
        assert_eq!(status(&db, b.id).await, MonitorStatus::Up);
        assert_eq!(step(&db, at(60)).await.unwrap(), [a.id]);
    }

    #[tokio::test]
    async fn no_target_at_all_is_still_a_turn() {
        let db = testing::db().await;
        let m = testing::monitor(&db).await;
        planned(&db, m.customer_id, &[], |am| am.by_tag = Set(true)).await;
        assert!(step(&db, at(0)).await.unwrap().is_empty());
        assert_eq!(all_turns(&db).await.len(), 1);
    }

    #[rstest]
    #[case::once(false, 1)]
    #[case::weekly(true, 0)]
    #[tokio::test]
    async fn one_that_passed_while_the_server_was_off(#[case] repeats: bool, #[case] n: usize) {
        let db = testing::db().await;
        let m = testing::monitor(&db).await;
        planned(&db, m.customer_id, &[m.id], |am| {
            if repeats {
                every_sunday(am);
            }
        })
        .await;
        assert!(step(&db, at(300)).await.unwrap().is_empty());
        assert_eq!(status(&db, m.id).await, MonitorStatus::Up);
        let turns = all_turns(&db).await;
        assert_eq!(turns.len(), n);
        assert!(
            turns
                .iter()
                .all(|t| t.ended_at == Some(at(60).fixed_offset()))
        );
    }

    #[tokio::test]
    async fn what_ended_is_kept_for_thirty_days() {
        let db = testing::db().await;
        let m = testing::monitor(&db).await;
        planned(&db, m.customer_id, &[m.id], |_| {}).await;
        let weekly = planned(&db, m.customer_id, &[m.id], every_sunday).await;
        step(&db, at(0)).await.unwrap();
        step(&db, at(60)).await.unwrap();
        let left = async |now| {
            prune(&db, now).await.unwrap();
            let schedules = maintenance::Entity::find().all(&db).await.unwrap();
            (
                all_turns(&db).await.len(),
                schedules.iter().map(|m| m.id).collect::<Vec<_>>(),
            )
        };
        let ended = at(60);
        assert_eq!(left(ended + Duration::days(29)).await.0, 2);
        // 한 번 goes with its turn; the repeating one has more to come.
        assert_eq!(left(ended + Duration::days(31)).await, (0, vec![weekly.id]));
    }

    #[tokio::test]
    async fn one_saved_after_its_time_waits_for_the_next() {
        let db = testing::db().await;
        let m = testing::monitor(&db).await;
        let schedule = planned(&db, m.customer_id, &[m.id], |am| {
            every_sunday(am);
            am.created_at = Set(at(20).fixed_offset());
        })
        .await;
        assert_eq!(turns(&schedule, at(21), 1)[0].start, at(7 * 24 * 60));
        step(&db, at(21)).await.unwrap();
        assert_eq!(status(&db, m.id).await, m.status);
        step(&db, at(7 * 24 * 60)).await.unwrap();
        assert_eq!(status(&db, m.id).await, MonitorStatus::Maintenance);
    }

    #[tokio::test]
    async fn skipped_days_and_cancelled_schedules_do_not_begin() {
        let db = testing::db().await;
        let m = testing::monitor(&db).await;
        let schedule = planned(&db, m.customer_id, &[m.id], |am| {
            every_sunday(am);
            am.skipped = Set(Some(serde_json::json!(["2026-12-27"])));
        })
        .await;
        assert!(step(&db, at(0)).await.unwrap().is_empty());
        let next = turns(&schedule, at(0), 2);
        assert_eq!(
            next.iter().map(|t| t.date.to_string()).collect::<Vec<_>>(),
            ["2027-01-03", "2027-01-10"]
        );

        // Cancelled during a turn: that one runs to its end, and no other begins.
        let week = 7 * 24 * 60;
        step(&db, at(week)).await.unwrap();
        cancel(&db, schedule.clone(), at(week + 5)).await.unwrap();
        assert_eq!(status(&db, m.id).await, MonitorStatus::Maintenance);
        assert_eq!(step(&db, at(week + 60)).await.unwrap(), [m.id]);
        assert!(step(&db, at(2 * week)).await.unwrap().is_empty());
        let kept = maintenance::Entity::find().one(&db).await.unwrap().unwrap();
        assert!(turns(&kept, at(0), 1).is_empty());

        // One that never began is gone.
        let other = planned(&db, m.customer_id, &[], |_| {}).await;
        cancel(&db, other.clone(), at(-5)).await.unwrap();
        assert!(
            maintenance::Entity::find_by_id(other.id)
                .one(&db)
                .await
                .unwrap()
                .is_none()
        );
    }
}
