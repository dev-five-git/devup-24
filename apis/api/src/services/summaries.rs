//! Checks added up per 15 minutes of UTC (check_summary, FR-045). Every time zone is a whole
//! number of quarters from UTC, so a day is cut exactly for any 상태 페이지. Each check is added
//! in the same transaction that stores it; days and longer spans are read from here, so they
//! stay the same after the checks themselves are deleted.

use std::time::Instant;

use chrono::{DateTime, Duration, NaiveDate, Utc};
use sea_orm::{
    ColumnTrait, ConnectionTrait, DatabaseConnection, DbBackend, DbErr, EntityTrait, QueryFilter,
    QueryOrder, QueryResult, Statement, TransactionTrait,
};

use super::settings;
use crate::models::check_result;

const QUARTER_SECONDS: i64 = 900;
/// app_setting: when the checks of versions without summaries had all been added up.
const FILLED_KEY: &str = "summaries_filled_at";
/// Quarters filled in one transaction: 7 days. SQLite has one writer at a time, and a check
/// waits at most 5 seconds for its turn.
const FILL_STEP: i64 = 7 * 96;
/// 요약 보관 기간 (FR-045: 2년).
pub const KEPT_DAYS: i64 = 730;

const COLUMNS: &str = "monitor_id, quarter, ok, failed, maintenance, latency_sum, latency_count";
/// Zeros, not NULL, when nothing matches; Postgres would widen a sum of big_int to numeric.
const SUMS: &str = "CAST(COALESCE(SUM(ok), 0) AS BIGINT) AS ok, \
     CAST(COALESCE(SUM(failed), 0) AS BIGINT) AS failed, \
     CAST(COALESCE(SUM(maintenance), 0) AS BIGINT) AS maintenance, \
     CAST(COALESCE(SUM(latency_sum), 0) AS BIGINT) AS latency_sum, \
     CAST(COALESCE(SUM(latency_count), 0) AS BIGINT) AS latency_count";

pub fn quarter_of(at: DateTime<Utc>) -> i64 {
    at.timestamp().div_euclid(QUARTER_SECONDS)
}

/// Checks added up over some span.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct Counts {
    pub ok: i64,
    pub failed: i64,
    /// Checks in 점검: not for or against 가용률.
    pub maintenance: i64,
    pub latency_sum: i64,
    pub latency_count: i64,
}

impl Counts {
    /// 가용률, cut to two decimals; None without checks.
    pub fn uptime(&self) -> Option<f64> {
        let total = self.ok + self.failed;
        (total > 0).then(|| ((self.ok as f64) * 10000.0 / (total as f64)).floor() / 100.0)
    }

    pub fn average_latency(&self) -> Option<i32> {
        (self.latency_count > 0)
            .then(|| i32::try_from(self.latency_sum / self.latency_count).unwrap_or(i32::MAX))
    }

    fn read(row: &QueryResult) -> Result<Self, DbErr> {
        Ok(Self {
            ok: row.try_get("", "ok")?,
            failed: row.try_get("", "failed")?,
            maintenance: row.try_get("", "maintenance")?,
            latency_sum: row.try_get("", "latency_sum")?,
            latency_count: row.try_get("", "latency_count")?,
        })
    }
}

impl std::ops::AddAssign for Counts {
    fn add_assign(&mut self, other: Self) {
        self.ok += other.ok;
        self.failed += other.failed;
        self.maintenance += other.maintenance;
        self.latency_sum += other.latency_sum;
        self.latency_count += other.latency_count;
    }
}

/// One local day of one monitor.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct DayCount {
    pub date: NaiveDate,
    pub counts: Counts,
}

/// Adds one check to its quarter. Call it in the transaction that stores the check.
pub async fn add<C: ConnectionTrait>(
    db: &C,
    monitor_id: i32,
    at: DateTime<Utc>,
    ok: bool,
    in_maintenance: bool,
    latency_ms: Option<i32>,
) -> Result<(), DbErr> {
    let (up, down, maintenance) = match (in_maintenance, ok) {
        (true, _) => (0, 0, 1),
        (false, true) => (1, 0, 0),
        (false, false) => (0, 1, 0),
    };
    let measured = latency_ms.filter(|_| ok);
    let sql = format!(
        "INSERT INTO check_summary ({COLUMNS}) \
         VALUES ({monitor_id}, {quarter}, {up}, {down}, {maintenance}, {latency}, {count}) \
         ON CONFLICT (monitor_id, quarter) DO UPDATE SET \
         ok = check_summary.ok + excluded.ok, \
         failed = check_summary.failed + excluded.failed, \
         maintenance = check_summary.maintenance + excluded.maintenance, \
         latency_sum = check_summary.latency_sum + excluded.latency_sum, \
         latency_count = check_summary.latency_count + excluded.latency_count",
        quarter = quarter_of(at),
        latency = measured.unwrap_or(0),
        count = i32::from(measured.is_some()),
    );
    db.execute_unprepared(&sql).await?;
    Ok(())
}

/// Whether every stored check is in the summaries. Until then none may be deleted.
pub async fn is_filled<C: ConnectionTrait>(db: &C) -> Result<bool, DbErr> {
    let at: Option<DateTime<Utc>> = settings::get(db, FILLED_KEY).await?;
    Ok(at.is_some())
}

/// Fills in the background until it is done, so 감시 goes on meanwhile (NFR-003: within 60
/// seconds of a start). A failure is tried again after a minute.
pub async fn fill_in_background(db: DatabaseConnection) {
    while let Err(e) = fill(&db).await {
        say_err!("[요약] 요약을 채우지 못했습니다. 1분 뒤 다시 합니다: {e}");
        tokio::time::sleep(std::time::Duration::from_secs(60)).await;
    }
}

/// Adds up the checks stored before this table existed, a monitor at a time, once. Stopped
/// halfway, the next start begins again; doing a monitor twice changes nothing.
/// Returns how many monitors were filled.
pub async fn fill(db: &DatabaseConnection) -> Result<usize, DbErr> {
    if is_filled(db).await? {
        return Ok(0);
    }
    let sql = "SELECT id FROM monitor WHERE EXISTS \
               (SELECT 1 FROM check_result WHERE monitor_id = monitor.id) ORDER BY id";
    let ids = db
        .query_all_raw(Statement::from_string(db.get_database_backend(), sql))
        .await?
        .iter()
        .map(|row| row.try_get("", "id"))
        .collect::<Result<Vec<i32>, DbErr>>()?;
    let total = ids.len();
    let started = Instant::now();
    if total > 0 {
        say!(
            "[요약] 지난 확인 기록의 요약을 채우는 중입니다 (감시 대상 {total}개). 감시는 계속됩니다."
        );
    }
    let mut said = started;
    for (done, id) in ids.into_iter().enumerate() {
        if said.elapsed().as_secs() >= 10 {
            said = Instant::now();
            say!("[요약] 요약을 채우는 중입니다 ({done}/{total}).");
        }
        fill_monitor(db, id).await?;
    }
    settings::put(db, FILLED_KEY, &Utc::now()).await?;
    if total > 0 {
        let seconds = started.elapsed().as_secs();
        say!("[요약] 요약을 다 채웠습니다 ({seconds}초).");
    }
    Ok(total)
}

/// Goes over one monitor's stored checks a step at a time, resting as long as each step took, so
/// checks that finish meanwhile get their turn to be stored.
async fn fill_monitor(db: &DatabaseConnection, monitor_id: i32) -> Result<(), DbErr> {
    let Some(first) = check_result::Entity::find()
        .filter(check_result::Column::MonitorId.eq(monitor_id))
        .order_by_asc(check_result::Column::CheckedAt)
        .one(db)
        .await?
    else {
        return Ok(());
    };
    // Checks after this moment are added as they are stored.
    let end = quarter_of(Utc::now()) + 1;
    let mut from = quarter_of(first.checked_at.with_timezone(&Utc));
    while from < end {
        let to = (from + FILL_STEP).min(end);
        let started = Instant::now();
        fill_quarters(db, monitor_id, from, to).await?;
        tokio::time::sleep(started.elapsed()).await;
        from = to;
    }
    Ok(())
}

/// Makes the summaries of quarters `from..to` again from the stored checks. A check that arrives
/// meanwhile is stored and added in one transaction, so it falls wholly before or after this one.
async fn fill_quarters(
    db: &DatabaseConnection,
    monitor_id: i32,
    from: i64,
    to: i64,
) -> Result<(), DbErr> {
    let start_of = |quarter: i64| {
        DateTime::from_timestamp(quarter * QUARTER_SECONDS, 0)
            .unwrap_or_default()
            .fixed_offset()
    };
    let txn = db.begin().await?;
    let backend = txn.get_database_backend();
    let (quarter, first, last) = match backend {
        DbBackend::Postgres => {
            // SQLite lets one writer in at a time; Postgres is asked to hold new checks back.
            txn.execute_unprepared("LOCK TABLE check_result IN SHARE MODE")
                .await?;
            (
                "CAST(FLOOR(EXTRACT(EPOCH FROM checked_at) / 900) AS BIGINT)",
                "$1",
                "$2",
            )
        }
        _ => (
            "(CAST(strftime('%s', checked_at) AS INTEGER) / 900)",
            "?",
            "?",
        ),
    };
    txn.execute_unprepared(&format!(
        "DELETE FROM check_summary \
         WHERE monitor_id = {monitor_id} AND quarter >= {from} AND quarter < {to}"
    ))
    .await?;
    let sql = format!(
        "INSERT INTO check_summary ({COLUMNS}) SELECT monitor_id, {quarter}, \
         SUM(CASE WHEN ok AND NOT in_maintenance THEN 1 ELSE 0 END), \
         SUM(CASE WHEN NOT ok AND NOT in_maintenance THEN 1 ELSE 0 END), \
         SUM(CASE WHEN in_maintenance THEN 1 ELSE 0 END), \
         SUM(CASE WHEN ok THEN COALESCE(latency_ms, 0) ELSE 0 END), \
         SUM(CASE WHEN ok AND latency_ms IS NOT NULL THEN 1 ELSE 0 END) \
         FROM check_result \
         WHERE monitor_id = {monitor_id} AND checked_at >= {first} AND checked_at < {last} \
         GROUP BY monitor_id, {quarter}"
    );
    txn.execute_raw(Statement::from_sql_and_values(
        backend,
        sql,
        [start_of(from).into(), start_of(to).into()],
    ))
    .await?;
    txn.commit().await
}

/// Local days of each monitor from `since`, cut `offset_minutes` from UTC. Days without a check
/// are left out.
pub async fn days<C: ConnectionTrait>(
    db: &C,
    ids: &[i32],
    since: DateTime<Utc>,
    offset_minutes: i32,
) -> Result<Vec<(i32, DayCount)>, DbErr> {
    if ids.is_empty() {
        return Ok(vec![]);
    }
    let list = ids.iter().map(i32::to_string).collect::<Vec<_>>().join(",");
    let day = format!(
        "((quarter * {QUARTER_SECONDS} + ({})) / 86400)",
        i64::from(offset_minutes) * 60
    );
    let sql = format!(
        "SELECT monitor_id, {day} AS day, {SUMS} FROM check_summary \
         WHERE monitor_id IN ({list}) AND quarter >= {} GROUP BY monitor_id, {day}",
        quarter_of(since)
    );
    db.query_all_raw(Statement::from_string(db.get_database_backend(), sql))
        .await?
        .iter()
        .map(|row| {
            let day: i64 = row.try_get("", "day")?;
            Ok((
                row.try_get("", "monitor_id")?,
                DayCount {
                    date: NaiveDate::default() + Duration::days(day),
                    counts: Counts::read(row)?,
                },
            ))
        })
        .collect()
}

/// Everything from the quarter `since` falls in.
pub async fn since<C: ConnectionTrait>(
    db: &C,
    monitor_id: i32,
    since: DateTime<Utc>,
) -> Result<Counts, DbErr> {
    let sql = format!(
        "SELECT {SUMS} FROM check_summary WHERE monitor_id = {monitor_id} AND quarter >= {}",
        quarter_of(since)
    );
    db.query_one_raw(Statement::from_string(db.get_database_backend(), sql))
        .await?
        .map_or(Ok(Counts::default()), |row| Counts::read(&row))
}

/// The start of the first quarter with a check (기록 시작일).
pub async fn first_at<C: ConnectionTrait>(
    db: &C,
    monitor_id: i32,
) -> Result<Option<DateTime<Utc>>, DbErr> {
    let sql = format!(
        "SELECT quarter FROM check_summary WHERE monitor_id = {monitor_id} ORDER BY quarter LIMIT 1"
    );
    let row = db
        .query_one_raw(Statement::from_string(db.get_database_backend(), sql))
        .await?;
    let quarter: Option<i64> = row.map(|r| r.try_get("", "quarter")).transpose()?;
    Ok(quarter.and_then(|q| DateTime::from_timestamp(q * QUARTER_SECONDS, 0)))
}

/// Deletes summaries past 요약 보관 기간.
pub async fn prune<C: ConnectionTrait>(db: &C, now: DateTime<Utc>) -> Result<(), DbErr> {
    let before = quarter_of(now - Duration::days(KEPT_DAYS));
    db.execute_unprepared(&format!(
        "DELETE FROM check_summary WHERE quarter < {before}"
    ))
    .await?;
    Ok(())
}

/// A migrated database and rows to test with, on SQLite here and on Postgres in migration_tests.
#[cfg(test)]
pub mod testing {
    use super::*;
    use crate::config::{Config, IN_MEMORY, create_db_connection};
    use crate::models::monitor::{MonitorKind, MonitorStatus};
    use crate::models::{check_result, customer, monitor};
    use sea_orm::{ActiveModelTrait, EntityTrait, Set};

    pub async fn db() -> DatabaseConnection {
        let db = create_db_connection(IN_MEMORY).await;
        vespertide::vespertide_migration!(&db)
            .await
            .expect("migrate");
        db
    }

    /// What a route is given, over a database of its own. Its engine never checks.
    pub async fn state() -> crate::utils::AppState {
        let db = db().await;
        crate::utils::AppState {
            engine: crate::engine::idle(db.clone()),
            db,
            config: Config {
                data_dir: std::env::temp_dir(),
                database_url: IN_MEMORY.to_string(),
                port: 0,
                listen: [127, 0, 0, 1],
                secure_cookies: false,
            },
            day_counts: Default::default(),
            address_lock: Default::default(),
            page_lock: Default::default(),
            unknown_names: Default::default(),
            api_keys: Default::default(),
        }
    }

    pub async fn monitor(db: &DatabaseConnection) -> monitor::Model {
        let now = Utc::now().fixed_offset();
        let customer = customer::ActiveModel {
            name: Set("요약 시험".to_string()),
            is_default: Set(false),
            created_at: Set(now),
            ..Default::default()
        }
        .insert(db)
        .await
        .expect("customer");
        monitor::ActiveModel {
            customer_id: Set(customer.id),
            name: Set("야간 백업".to_string()),
            kind: Set(MonitorKind::Heartbeat),
            status: Set(MonitorStatus::Up),
            created_at: Set(now),
            ..Default::default()
        }
        .insert(db)
        .await
        .expect("monitor")
    }

    /// A stored check that no summary knows of, as v0.1.0 left them.
    pub async fn check(
        db: &DatabaseConnection,
        monitor_id: i32,
        at: DateTime<Utc>,
        latency_ms: Option<i32>,
        in_maintenance: bool,
    ) {
        check_result::ActiveModel {
            monitor_id: Set(monitor_id),
            checked_at: Set(at.fixed_offset()),
            ok: Set(latency_ms.is_some()),
            latency_ms: Set(latency_ms),
            in_maintenance: Set(in_maintenance),
            ..Default::default()
        }
        .insert(db)
        .await
        .expect("check");
    }

    fn at(text: &str) -> DateTime<Utc> {
        text.parse().expect("time")
    }

    async fn cut(db: &DatabaseConnection, id: i32, offset_minutes: i32) -> Vec<(String, Counts)> {
        let mut found: Vec<_> = days(db, &[id], at("2026-12-01T00:00:00Z"), offset_minutes)
            .await
            .expect("days")
            .into_iter()
            .map(|(_, d)| (d.date.to_string(), d.counts))
            .collect();
        found.sort_by(|a, b| a.0.cmp(&b.0));
        found
    }

    /// Old checks are filled in once, new ones added, and every day reads the same after the
    /// checks are deleted.
    pub async fn days_outlive_their_checks(db: &DatabaseConnection) {
        let m = monitor(db).await;
        // 23:59:59 and 00:00 in Seoul; 23:59 and 00:00 in Nepal (+5:45); one in 점검.
        check(db, m.id, at("2026-12-20T14:59:59Z"), Some(100), false).await;
        check(db, m.id, at("2026-12-20T15:00:00Z"), Some(300), false).await;
        check(db, m.id, at("2026-12-20T18:14:00Z"), None, false).await;
        check(db, m.id, at("2026-12-20T18:15:00Z"), Some(200), false).await;
        // This one came after the update, before its monitor was filled: not counted twice.
        check(db, m.id, at("2026-12-21T01:00:00Z"), None, true).await;
        add(db, m.id, at("2026-12-21T01:00:00Z"), false, true, None)
            .await
            .expect("add");
        assert!(!is_filled(db).await.expect("filled"));
        assert_eq!(fill(db).await.expect("fill"), 1);
        assert!(is_filled(db).await.expect("filled"));
        assert_eq!(fill(db).await.expect("fill again"), 0);
        // In the same quarter as the one in 점검.
        add(db, m.id, at("2026-12-21T01:14:59Z"), true, false, Some(400))
            .await
            .expect("add");

        let counts = |ok, failed, maintenance, latency_sum, latency_count| Counts {
            ok,
            failed,
            maintenance,
            latency_sum,
            latency_count,
        };
        let seoul = vec![
            ("2026-12-20".to_string(), counts(1, 0, 0, 100, 1)),
            ("2026-12-21".to_string(), counts(3, 1, 1, 900, 3)),
        ];
        let nepal = vec![
            ("2026-12-20".to_string(), counts(2, 1, 0, 400, 2)),
            ("2026-12-21".to_string(), counts(2, 0, 1, 600, 2)),
        ];
        assert_eq!(cut(db, m.id, 540).await, seoul);
        assert_eq!(cut(db, m.id, 345).await, nepal);
        assert_eq!(cut(db, m.id, -300).await.len(), 1);

        check_result::Entity::delete_many()
            .exec(db)
            .await
            .expect("delete checks");
        assert_eq!(cut(db, m.id, 540).await, seoul);
        assert_eq!(cut(db, m.id, 345).await, nepal);
        let all = since(db, m.id, at("2026-12-01T00:00:00Z"))
            .await
            .expect("since");
        assert_eq!(all, counts(4, 1, 1, 1000, 4));
        assert_eq!(all.uptime(), Some(80.0));
        assert_eq!(all.average_latency(), Some(250));
        assert_eq!(
            first_at(db, m.id).await.expect("first"),
            Some(at("2026-12-20T14:45:00Z"))
        );

        // Deleting the monitor takes its summaries along.
        monitor::Entity::delete_by_id(m.id)
            .exec(db)
            .await
            .expect("delete monitor");
        assert_eq!(first_at(db, m.id).await.expect("first"), None);
        customer::Entity::delete_by_id(m.customer_id)
            .exec(db)
            .await
            .expect("delete customer");
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use rstest::rstest;

    #[tokio::test]
    async fn days_outlive_their_checks_on_sqlite() {
        testing::days_outlive_their_checks(&testing::db().await).await;
    }

    /// 20 days, a check every 6 hours: three steps, every check counted once.
    #[tokio::test]
    async fn filling_in_steps_misses_and_repeats_nothing() {
        let db = testing::db().await;
        let m = testing::monitor(&db).await;
        let now = Utc::now();
        for i in 0..80 {
            testing::check(&db, m.id, now - Duration::hours(6 * i), Some(10), false).await;
        }
        assert_eq!(fill(&db).await.unwrap(), 1);
        let counts = since(&db, m.id, now - Duration::days(30)).await.unwrap();
        assert_eq!((counts.ok, counts.latency_sum), (80, 800));
    }

    #[rstest]
    #[case::nothing(Counts::default(), None, None)]
    #[case::only_in_maintenance(Counts { maintenance: 3, ..Counts::default() }, None, None)]
    #[case::cut_not_rounded_up(
        Counts { ok: 1439, failed: 1, latency_sum: 301, latency_count: 2, ..Counts::default() },
        Some(99.93),
        Some(150)
    )]
    fn uptime_and_latency(
        #[case] counts: Counts,
        #[case] uptime: Option<f64>,
        #[case] latency: Option<i32>,
    ) {
        assert_eq!(counts.uptime(), uptime);
        assert_eq!(counts.average_latency(), latency);
    }
}
