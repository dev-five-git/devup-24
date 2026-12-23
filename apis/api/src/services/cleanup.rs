//! 오래된 기록 정리 (FR-045): every hour, and what came of it for 설정 > 데이터 and the dashboard.

use std::sync::{Mutex, PoisonError};

use chrono::{DateTime, Duration, Utc};
use sea_orm::{
    ColumnTrait, ConnectionTrait, DatabaseConnection, DbBackend, DbErr, EntityTrait, QueryFilter,
    RuntimeErr, Statement,
};
use serde::{Deserialize, Serialize};
use vespera::Schema;

use crate::models::{
    admin_session, check_result, incident, login_challenge, monitor_event, notification_log,
};
use crate::services::settings::{self, RETENTION_KEY, Retention};
use crate::services::{api_requests, login_log, maintenance, summaries};

pub const EVERY_SECS: u64 = 3600;
const CLEANUP_KEY: &str = "cleanup";
/// Not done for this long, it is told of on the dashboard too (유진 12/22).
const OVERDUE_HOURS: i64 = 24;

/// Why it failed, for the line of 설정 > 데이터. What the database said is in the log.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub enum CleanupReason {
    /// 디스크 쓰기 권한 없음 (SQLite)
    NoPermission,
    /// 디스크 공간 부족 (SQLite)
    DiskFull,
    /// 데이터베이스 서버의 디스크 공간 부족: Postgres may be on another one.
    ServerDiskFull,
    /// 데이터베이스 연결 실패 (Postgres)
    NoConnection,
    Other,
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Failure {
    /// The first of those in a row.
    pub since: DateTime<Utc>,
    pub at: DateTime<Utc>,
    pub reason: CleanupReason,
}

/// What came of it so far.
#[derive(Debug, Clone, Default, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Outcome {
    /// The last time all of it was done. None: never yet.
    pub succeeded_at: Option<DateTime<Utc>>,
    /// 확인 기록 it deleted then.
    pub checks_deleted: u64,
    /// None: the last one was done.
    pub failure: Option<Failure>,
}

impl Outcome {
    pub fn overdue(&self, now: DateTime<Utc>) -> bool {
        self.failure.as_ref().is_some_and(|f| {
            now - self.succeeded_at.unwrap_or(f.since) >= Duration::hours(OVERDUE_HOURS)
        })
    }
}

/// The outcome of this process's last turn. It counts before the stored one: a disk that takes
/// nothing does not take the failure either.
pub type Last = Mutex<Option<Outcome>>;

pub async fn last(db: &DatabaseConnection, kept: &Last) -> Result<Outcome, DbErr> {
    let here = kept.lock().unwrap_or_else(PoisonError::into_inner).clone();
    match here {
        Some(outcome) => Ok(outcome),
        None => Ok(settings::get(db, CLEANUP_KEY).await?.unwrap_or_default()),
    }
}

/// One turn. Only what could also be stored was done.
pub async fn turn(db: &DatabaseConnection, kept: &Last, now: DateTime<Utc>) {
    let before = last(db, kept).await.unwrap_or_default();
    let done = async {
        let outcome = Outcome {
            succeeded_at: Some(now),
            checks_deleted: prune(db, now).await?,
            failure: None,
        };
        settings::put(db, CLEANUP_KEY, &outcome).await?;
        Ok::<_, DbErr>(outcome)
    };
    let outcome = match done.await {
        Ok(outcome) => outcome,
        Err(e) => {
            say_err!("[정리] 오래된 기록을 지우지 못했습니다: {e}");
            let outcome = Outcome {
                failure: Some(Failure {
                    since: before.failure.map_or(now, |f| f.since),
                    at: now,
                    reason: reason(&e, db.get_database_backend() == DbBackend::Postgres),
                }),
                ..before
            };
            if let Err(e) = settings::put(db, CLEANUP_KEY, &outcome).await {
                say_err!("[정리] 결과를 저장하지 못했습니다: {e}");
            }
            outcome
        }
    };
    *kept.lock().unwrap_or_else(PoisonError::into_inner) = Some(outcome);
}

fn reason(e: &DbErr, postgres: bool) -> CleanupReason {
    // The database was not even asked: SQLite is a file, there is nothing to connect to.
    let unasked = if postgres {
        CleanupReason::NoConnection
    } else {
        CleanupReason::Other
    };
    let said = match e {
        DbErr::Conn(RuntimeErr::SqlxError(e))
        | DbErr::Exec(RuntimeErr::SqlxError(e))
        | DbErr::Query(RuntimeErr::SqlxError(e)) => e,
        DbErr::Conn(_) | DbErr::ConnectionAcquire(_) => return unasked,
        _ => return CleanupReason::Other,
    };
    said.as_database_error()
        .map_or(unasked, |e| reason_of_code(&e.code().unwrap_or_default()))
}

/// Five characters are Postgres's (SQLSTATE), fewer are SQLite's, whose low byte is the kind.
fn reason_of_code(code: &str) -> CleanupReason {
    if code.len() == 5 {
        return match code {
            "53100" => CleanupReason::ServerDiskFull,
            _ if code.starts_with("08") || code.starts_with("57P") => CleanupReason::NoConnection,
            _ => CleanupReason::Other,
        };
    }
    match code.parse::<u32>().map(|n| n & 0xff) {
        // PERM, READONLY, CANTOPEN: the file, or the folder its journal is made in.
        Ok(3 | 8 | 14) => CleanupReason::NoPermission,
        Ok(13) => CleanupReason::DiskFull,
        _ => CleanupReason::Other,
    }
}

/// Deletes what is past its time: 확인 기록 by its own setting, summaries, 장애 이력 and 발송 기록 by
/// 요약 보관 기간, events after a year. An outage still going on stays however old. How many 확인 기록.
pub async fn prune(db: &DatabaseConnection, now: DateTime<Utc>) -> Result<u64, DbErr> {
    let retention: Retention = settings::get(db, RETENTION_KEY).await?.unwrap_or_default();
    let (check_days, summary_days) = retention.days();
    let ago = |days| (now - Duration::days(days)).fixed_offset();
    // Not before all of them are in the summaries: what is deleted cannot be added up later.
    let checks = if summaries::is_filled(db).await? {
        check_result::Entity::delete_many()
            .filter(check_result::Column::CheckedAt.lt(ago(check_days)))
            .exec(db)
            .await?
            .rows_affected
    } else {
        0
    };
    summaries::prune(db, now - Duration::days(summary_days)).await?;
    monitor_event::Entity::delete_many()
        .filter(monitor_event::Column::OccurredAt.lt(ago(365)))
        .exec(db)
        .await?;
    notification_log::Entity::delete_many()
        .filter(notification_log::Column::SentAt.lt(ago(summary_days)))
        .exec(db)
        .await?;
    incident::Entity::delete_many()
        .filter(incident::Column::ResolvedAt.lt(ago(summary_days)))
        .exec(db)
        .await?;
    admin_session::Entity::delete_many()
        .filter(admin_session::Column::ExpiresAt.lt(now.fixed_offset()))
        .exec(db)
        .await?;
    login_challenge::Entity::delete_many()
        .filter(login_challenge::Column::ExpiresAt.lt(now.fixed_offset()))
        .exec(db)
        .await?;
    login_log::prune(db, now).await?;
    api_requests::prune(db, now).await?;
    maintenance::prune(db, now).await?;
    Ok(checks)
}

/// 데이터 용량: what the database takes on the disk, with the room of deleted rows that is kept for
/// the next ones (유진 12/23). None when it cannot be told.
pub async fn data_bytes(db: &DatabaseConnection) -> Option<i64> {
    let backend = db.get_database_backend();
    let sql = if backend == DbBackend::Postgres {
        "SELECT pg_database_size(current_database()) AS bytes"
    } else {
        "SELECT page_count * page_size AS bytes FROM pragma_page_count(), pragma_page_size()"
    };
    let row = db.query_one_raw(Statement::from_string(backend, sql)).await;
    row.ok()??.try_get("", "bytes").ok()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::{status_notice, status_page};
    use crate::services::summaries::testing;
    use rstest::rstest;
    use sea_orm::{ActiveModelTrait, PaginatorTrait, Set};

    async fn outage(
        db: &DatabaseConnection,
        monitor_id: i32,
        from: i64,
        until: Option<i64>,
    ) -> i32 {
        let ago = |days| (Utc::now() - Duration::days(days)).fixed_offset();
        let incident = incident::ActiveModel {
            monitor_id: Set(monitor_id),
            started_at: Set(ago(from)),
            resolved_at: Set(until.map(ago)),
            ..Default::default()
        };
        incident.insert(db).await.unwrap().id
    }

    /// What somebody wrote of an outage stays when that is deleted (유진 12/23).
    #[tokio::test]
    async fn a_notice_outlives_its_outage() {
        let db = testing::db().await;
        let m = testing::monitor(&db).await;
        let now = Utc::now();
        let old = outage(&db, m.id, 900, Some(800)).await;
        let page = status_page::ActiveModel {
            customer_id: Set(m.customer_id),
            slug: Set("devfive".into()),
            title: Set("서비스 상태".into()),
            created_at: Set(now.fixed_offset()),
            ..Default::default()
        };
        let page = page.insert(&db).await.unwrap();
        let notice = status_notice::ActiveModel {
            status_page_id: Set(page.id),
            title: Set("응답 지연".into()),
            state: Set(status_notice::NoticeState::Resolved),
            incident_id: Set(Some(old)),
            created_at: Set((now - Duration::days(900)).fixed_offset()),
            ..Default::default()
        };
        notice.insert(&db).await.unwrap();
        prune(&db, now).await.unwrap();
        assert_eq!(incident::Entity::find().count(&db).await.unwrap(), 0);
        assert_eq!(status_notice::Entity::find().count(&db).await.unwrap(), 1);
    }

    /// 원본 보관 기간 takes the checks, not the days they made; 요약 보관 기간 takes those too, and the
    /// 장애 이력 that is over.
    #[rstest]
    #[case::as_installed(None, 1, 2, 3)]
    #[case::longer(Some((730, 1825)), 2, 3, 4)]
    #[case::shorter(Some((30, 365)), 1, 2, 2)]
    #[tokio::test]
    async fn what_is_past_its_time_goes(
        #[case] kept: Option<(i64, i64)>,
        #[case] checks: u64,
        #[case] in_days: i64,
        #[case] incidents: u64,
    ) {
        let db = testing::db().await;
        let m = testing::monitor(&db).await;
        let now = Utc::now();
        if let Some((check_days, summary_days)) = kept {
            let saved = Retention {
                check_days,
                summary_days,
            };
            settings::put(&db, RETENTION_KEY, &saved).await.unwrap();
        }
        for days in [1, 100, 800] {
            testing::check(&db, m.id, now - Duration::days(days), Some(120), false).await;
        }
        outage(&db, m.id, 900, Some(800)).await;
        outage(&db, m.id, 800, Some(700)).await;
        outage(&db, m.id, 10, Some(9)).await;
        outage(&db, m.id, 900, None).await;
        // Nothing is deleted before it is added up.
        assert_eq!(prune(&db, now).await.unwrap(), 0);
        assert_eq!(check_result::Entity::find().count(&db).await.unwrap(), 3);
        summaries::fill(&db).await.unwrap();
        assert_eq!(prune(&db, now).await.unwrap(), 3 - checks);
        let left = check_result::Entity::find().count(&db).await.unwrap();
        assert_eq!(left, checks);
        let since = now - Duration::days(1000);
        let counts = summaries::since(&db, m.id, since).await.unwrap();
        assert_eq!(counts.ok, in_days);
        let left = incident::Entity::find().count(&db).await.unwrap();
        assert_eq!(left, incidents);
    }

    #[tokio::test]
    async fn a_failure_is_known_until_the_next_one_that_is_done() {
        let db = testing::db().await;
        let kept = Last::default();
        let start = Utc::now();
        let at = |hours| start + Duration::hours(hours);
        let writes = async |on: bool| {
            let sql = format!("PRAGMA query_only = {}", if on { "OFF" } else { "ON" });
            db.execute_unprepared(&sql).await.unwrap();
        };
        assert_eq!(last(&db, &kept).await.unwrap(), Outcome::default());
        turn(&db, &kept, at(0)).await;
        let done = last(&db, &kept).await.unwrap();
        assert_eq!((done.succeeded_at, &done.failure), (Some(at(0)), &None));

        writes(false).await;
        turn(&db, &kept, at(1)).await;
        turn(&db, &kept, at(2)).await;
        let failed = last(&db, &kept).await.unwrap();
        let failure = Failure {
            since: at(1),
            at: at(2),
            reason: CleanupReason::NoPermission,
        };
        assert_eq!(failed.failure, Some(failure));
        assert_eq!(failed.succeeded_at, Some(at(0)));
        assert!(!failed.overdue(at(23)) && failed.overdue(at(24)));
        // It could not be stored: a restart knows only of the one that was done.
        assert_eq!(last(&db, &Last::default()).await.unwrap(), done);

        writes(true).await;
        turn(&db, &kept, at(30)).await;
        let again = last(&db, &Last::default()).await.unwrap();
        assert_eq!((again.succeeded_at, &again.failure), (Some(at(30)), &None));
        assert!(!again.overdue(at(90)), "the server was off, nothing failed");
    }

    #[test]
    fn one_that_was_never_done_counts_from_its_first_failure() {
        let now = Utc::now();
        let failure = Failure {
            since: now,
            at: now,
            reason: CleanupReason::Other,
        };
        let never = Outcome {
            failure: Some(failure),
            ..Outcome::default()
        };
        assert!(!never.overdue(now) && never.overdue(now + Duration::hours(24)));
    }

    #[rstest]
    #[case::readonly("8", CleanupReason::NoPermission)]
    #[case::readonly_folder("1544", CleanupReason::NoPermission)]
    #[case::journal("14", CleanupReason::NoPermission)]
    #[case::full("13", CleanupReason::DiskFull)]
    #[case::damaged("11", CleanupReason::Other)]
    #[case::postgres_full("53100", CleanupReason::ServerDiskFull)]
    #[case::postgres_gone("57P01", CleanupReason::NoConnection)]
    #[case::postgres_lost("08006", CleanupReason::NoConnection)]
    #[case::postgres_other("42501", CleanupReason::Other)]
    #[case::none("", CleanupReason::Other)]
    fn a_reason_people_can_act_on(#[case] code: &str, #[case] expected: CleanupReason) {
        assert_eq!(reason_of_code(code), expected);
    }

    #[test]
    fn what_never_reached_the_database_is_the_connection() {
        let gone = DbErr::Conn(RuntimeErr::Internal("gone".into()));
        assert_eq!(reason(&gone, true), CleanupReason::NoConnection);
        assert_eq!(reason(&gone, false), CleanupReason::Other);
        let other = DbErr::Custom("?".into());
        assert_eq!(reason(&other, true), CleanupReason::Other);
    }

    #[tokio::test]
    async fn the_size_is_what_it_takes_on_the_disk() {
        let db = testing::db().await;
        let empty = data_bytes(&db).await.unwrap();
        assert!(empty > 0);
        // Far more than the room the migrations left, which is taken first.
        let blob = "x".repeat(5_000_000);
        settings::put(&db, "big", &blob).await.unwrap();
        let full = data_bytes(&db).await.unwrap();
        assert!(empty < 1_000_000 && full > 5_000_000);
        // The room is kept for the next ones.
        settings::remove(&db, "big").await.unwrap();
        assert_eq!(data_bytes(&db).await, Some(full));
    }
}
