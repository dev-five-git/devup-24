//! Checks counted per local day, behind the 90 bars of a 상태 페이지. Counting reads every check of
//! 90 days (one a minute is 130,000 for each monitor), so the result is kept for a minute: many
//! visitors at once, as in a 장애, cost one count. The state now, outages and notices are not
//! kept; they are read on every request.

use std::collections::HashMap;
use std::sync::{Arc, Mutex, PoisonError};
use std::time::{Duration, Instant};

use chrono::{DateTime, Utc};
use sea_orm::{ConnectionTrait, DbBackend, DbErr, Statement};

const KEPT_FOR: Duration = Duration::from_secs(60);

/// Checks of one local day with one result, counted in SQL.
#[derive(Debug, Clone)]
pub struct DayCount {
    pub day: String,
    pub ok: bool,
    pub maintenance: bool,
    pub n: i64,
}

type Counts = Arc<Vec<(i32, DayCount)>>;
/// Monitors, the first moment counted, and the offset days are cut with.
type Key = (Vec<i32>, DateTime<Utc>, i32);
/// Locked while counting, so requests for the same counts wait for one query.
type Slot = Arc<tokio::sync::Mutex<Option<(Instant, Counts)>>>;

/// Belongs to one database (AppState), never to the process.
#[derive(Clone)]
pub struct DayCounts {
    slots: Arc<Mutex<HashMap<Key, Slot>>>,
    kept_for: Duration,
}

impl Default for DayCounts {
    fn default() -> Self {
        Self::kept_for(KEPT_FOR)
    }
}

impl DayCounts {
    fn kept_for(kept_for: Duration) -> Self {
        Self {
            slots: Arc::default(),
            kept_for,
        }
    }

    pub async fn get<C: ConnectionTrait>(
        &self,
        db: &C,
        ids: &[i32],
        since: DateTime<Utc>,
        offset_minutes: i32,
    ) -> Result<Counts, DbErr> {
        let mut key_ids = ids.to_vec();
        key_ids.sort_unstable();
        let slot = self.slot((key_ids, since, offset_minutes));
        let mut kept = slot.lock().await;
        if let Some((at, counts)) = kept.as_ref()
            && at.elapsed() < self.kept_for
        {
            return Ok(counts.clone());
        }
        let counts = Arc::new(daily(db, ids, since, offset_minutes).await?);
        *kept = Some((Instant::now(), counts.clone()));
        Ok(counts)
    }

    /// The slot for `key`; slots nobody waits for and whose minute is over go first.
    fn slot(&self, key: Key) -> Slot {
        let mut slots = self.slots.lock().unwrap_or_else(PoisonError::into_inner);
        slots.retain(|_, slot| {
            Arc::strong_count(slot) > 1
                || slot.try_lock().is_ok_and(|kept| {
                    kept.as_ref()
                        .is_some_and(|(at, _)| at.elapsed() < self.kept_for)
                })
        });
        slots.entry(key).or_default().clone()
    }
}

/// (monitor_id, day, ok, count) rows for the last 90 local days, grouped in SQL.
async fn daily<C: ConnectionTrait>(
    db: &C,
    ids: &[i32],
    since: DateTime<Utc>,
    offset_minutes: i32,
) -> Result<Vec<(i32, DayCount)>, DbErr> {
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

#[cfg(test)]
mod tests {
    use super::*;
    use sea_orm::{ConnectOptions, Database, DatabaseConnection};

    async fn db() -> DatabaseConnection {
        let mut options = ConnectOptions::new("sqlite::memory:");
        options.max_connections(1);
        let db = Database::connect(options).await.unwrap();
        db.execute_unprepared(
            "CREATE TABLE check_result (monitor_id INTEGER NOT NULL, checked_at TEXT NOT NULL, \
             ok BOOLEAN NOT NULL, in_maintenance BOOLEAN NOT NULL)",
        )
        .await
        .unwrap();
        db
    }

    async fn check(db: &DatabaseConnection, monitor: i32) {
        db.execute_unprepared(&format!(
            "INSERT INTO check_result VALUES ({monitor}, '2026-12-21T01:00:00+00:00', 1, 0)"
        ))
        .await
        .unwrap();
    }

    fn total(counts: &Counts) -> i64 {
        counts.iter().map(|(_, c)| c.n).sum()
    }

    fn since() -> DateTime<Utc> {
        "2026-12-01T00:00:00Z".parse().unwrap()
    }

    #[tokio::test]
    async fn counts_are_kept_for_the_same_monitors_and_offset() {
        let db = db().await;
        check(&db, 1).await;
        let counts = DayCounts::default();
        let first = counts.get(&db, &[1, 2], since(), 540).await.unwrap();
        assert_eq!(total(&first), 1);
        assert_eq!(first[0].1.day, "2026-12-21");

        check(&db, 2).await;
        let kept = counts.get(&db, &[2, 1], since(), 540).await.unwrap();
        assert!(Arc::ptr_eq(&first, &kept));
        // Another set of monitors, or days cut elsewhere, is counted by itself.
        let other = counts.get(&db, &[2], since(), 540).await.unwrap();
        assert_eq!(total(&other), 1);
        let elsewhere = counts.get(&db, &[1, 2], since(), -300).await.unwrap();
        assert_eq!(total(&elsewhere), 2);
        assert_eq!(elsewhere[0].1.day, "2026-12-20");
    }

    #[tokio::test]
    async fn counts_again_after_their_time_and_forgets_old_ones() {
        let db = db().await;
        let counts = DayCounts::kept_for(Duration::ZERO);
        assert_eq!(
            total(&counts.get(&db, &[1], since(), 540).await.unwrap()),
            0
        );
        check(&db, 1).await;
        assert_eq!(
            total(&counts.get(&db, &[1], since(), 540).await.unwrap()),
            1
        );
        counts.get(&db, &[2], since(), 540).await.unwrap();
        assert_eq!(counts.slots.lock().unwrap().len(), 1);
    }

    #[tokio::test]
    async fn requests_at_once_share_one_count() {
        let db = db().await;
        check(&db, 1).await;
        let counts = DayCounts::default();
        let (a, b) = tokio::join!(
            counts.get(&db, &[1], since(), 540),
            counts.get(&db, &[1], since(), 540)
        );
        assert!(Arc::ptr_eq(&a.unwrap(), &b.unwrap()));
    }
}
