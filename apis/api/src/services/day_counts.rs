//! Local days of checks behind the 90 bars of a 상태 페이지, kept for a minute: many visitors at
//! once, as in a 장애, cost one query. The state now, outages and notices are not kept; they are
//! read on every request.

use std::collections::HashMap;
use std::sync::{Arc, Mutex, PoisonError};
use std::time::{Duration, Instant};

use chrono::{DateTime, Utc};
use sea_orm::{ConnectionTrait, DbErr};

use super::summaries::{self, DayCount};

const KEPT_FOR: Duration = Duration::from_secs(60);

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
        let counts = Arc::new(summaries::days(db, ids, since, offset_minutes).await?);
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

#[cfg(test)]
mod tests {
    use super::*;
    use sea_orm::{ConnectOptions, Database, DatabaseConnection};

    async fn db() -> DatabaseConnection {
        let mut options = ConnectOptions::new("sqlite::memory:");
        options.max_connections(1);
        let db = Database::connect(options).await.unwrap();
        db.execute_unprepared(
            "CREATE TABLE check_summary (monitor_id INTEGER, quarter INTEGER, ok INTEGER, \
             failed INTEGER, maintenance INTEGER, latency_sum INTEGER, latency_count INTEGER)",
        )
        .await
        .unwrap();
        db
    }

    async fn check(db: &DatabaseConnection, monitor: i32) {
        let quarter = summaries::quarter_of("2026-12-21T01:00:00Z".parse().unwrap());
        db.execute_unprepared(&format!(
            "INSERT INTO check_summary VALUES ({monitor}, {quarter}, 1, 0, 0, 0, 0)"
        ))
        .await
        .unwrap();
    }

    fn total(counts: &Counts) -> i64 {
        counts.iter().map(|(_, d)| d.counts.ok).sum()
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
        assert_eq!(first[0].1.date.to_string(), "2026-12-21");

        check(&db, 2).await;
        let kept = counts.get(&db, &[2, 1], since(), 540).await.unwrap();
        assert!(Arc::ptr_eq(&first, &kept));
        // Another set of monitors, or days cut elsewhere, is counted by itself.
        let other = counts.get(&db, &[2], since(), 540).await.unwrap();
        assert_eq!(total(&other), 1);
        let elsewhere = counts.get(&db, &[1, 2], since(), -300).await.unwrap();
        assert_eq!(total(&elsewhere), 2);
        assert_eq!(elsewhere[0].1.date.to_string(), "2026-12-20");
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
