//! Closing an outage although nobody knows whether it recovered: its monitor was paused (FR-018,
//! 감시 중지로 종료), or a 점검 began (FR-037, 점검 시작으로 종료).

use chrono::{DateTime, FixedOffset};
use sea_orm::{ColumnTrait, ConnectionTrait, DbErr, EntityTrait, QueryFilter, QueryOrder, Set};

use crate::models::incident;
use crate::models::monitor_event::{self, MonitorEventKind};

fn closed(at: DateTime<FixedOffset>) -> incident::ActiveModel {
    incident::ActiveModel {
        resolved_at: Set(Some(at)),
        closed_by_pause: Set(Some(true)),
        updated_at: Set(Some(at)),
        ..Default::default()
    }
}

/// Closes the monitor's open outage as of the pause and returns how many there were. No 회복
/// event and no alert: nobody knows whether it recovered. A notice on a status page stays as it
/// is, for a person to close.
pub async fn close_by_pause<C: ConnectionTrait>(
    db: &C,
    monitor_id: i32,
    at: DateTime<FixedOffset>,
) -> Result<i32, DbErr> {
    let done = incident::Entity::update_many()
        .set(closed(at))
        .filter(incident::Column::MonitorId.eq(monitor_id))
        .filter(incident::Column::ResolvedAt.is_null())
        .exec(db)
        .await?;
    Ok(i32::try_from(done.rows_affected).unwrap_or(i32::MAX))
}

/// The same for monitors whose 점검 begins.
pub async fn close_by_maintenance<C: ConnectionTrait>(
    db: &C,
    monitors: &[i32],
    at: DateTime<FixedOffset>,
) -> Result<u64, DbErr> {
    let done = incident::Entity::update_many()
        .set(incident::ActiveModel {
            resolved_at: Set(Some(at)),
            closed_by_maintenance: Set(Some(true)),
            updated_at: Set(Some(at)),
            ..Default::default()
        })
        .filter(incident::Column::MonitorId.is_in(monitors.to_vec()))
        .filter(incident::Column::ResolvedAt.is_null())
        .exec(db)
        .await?;
    Ok(done.rows_affected)
}

/// Up to v0.1.1 a pause left the outage open: it kept growing, and stayed open for good when the
/// monitor was fine once resumed. Closes those as of the first pause in them; since then there
/// are none, so later starts find nothing.
pub async fn close_left_open<C: ConnectionTrait>(db: &C) -> Result<u64, DbErr> {
    let open = incident::Entity::find()
        .filter(incident::Column::ResolvedAt.is_null())
        .all(db)
        .await?;
    let mut n = 0;
    for i in open {
        let pause = monitor_event::Entity::find()
            .filter(monitor_event::Column::MonitorId.eq(i.monitor_id))
            .filter(monitor_event::Column::Kind.eq(MonitorEventKind::Paused))
            .filter(monitor_event::Column::OccurredAt.gte(i.started_at))
            .order_by_asc(monitor_event::Column::OccurredAt)
            .one(db)
            .await?;
        if let Some(pause) = pause {
            n += incident::Entity::update_many()
                .set(closed(pause.occurred_at))
                .filter(incident::Column::Id.eq(i.id))
                .exec(db)
                .await?
                .rows_affected;
        }
    }
    Ok(n)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::services::summaries::testing;
    use chrono::{Duration, Utc};
    use sea_orm::ActiveModelTrait;

    /// Minutes after the outage began: the events, and when it is closed.
    #[rstest::rstest]
    #[case::paused_and_still_is(&[(20, MonitorEventKind::Paused)], Some(20))]
    #[case::fine_once_resumed(&[(20, MonitorEventKind::Paused), (30, MonitorEventKind::Resumed)], Some(20))]
    #[case::paused_twice(&[(20, MonitorEventKind::Paused), (40, MonitorEventKind::Paused)], Some(20))]
    #[case::paused_only_before_it(&[(-20, MonitorEventKind::Paused), (-10, MonitorEventKind::Resumed)], None)]
    #[case::never_paused(&[], None)]
    #[tokio::test]
    async fn an_outage_left_open_by_a_pause_is_closed_at_the_pause(
        #[case] events: &[(i64, MonitorEventKind)],
        #[case] closed_after: Option<i64>,
    ) {
        let db = testing::db().await;
        let m = testing::monitor(&db).await;
        let start = (Utc::now() - Duration::hours(2)).fixed_offset();
        incident::ActiveModel {
            monitor_id: Set(m.id),
            started_at: Set(start),
            ..Default::default()
        }
        .insert(&db)
        .await
        .unwrap();
        for (minutes, kind) in events {
            monitor_event::ActiveModel {
                customer_id: Set(m.customer_id),
                monitor_id: Set(m.id),
                kind: Set(kind.clone()),
                occurred_at: Set(start + Duration::minutes(*minutes)),
                ..Default::default()
            }
            .insert(&db)
            .await
            .unwrap();
        }
        let n = u64::from(closed_after.is_some());
        assert_eq!(close_left_open(&db).await.unwrap(), n);
        let i = incident::Entity::find().one(&db).await.unwrap().unwrap();
        let after = i.resolved_at.map(|t| (t - i.started_at).num_minutes());
        assert_eq!(
            (after, i.closed_by_pause),
            (closed_after, closed_after.map(|_| true))
        );
        // The next start finds nothing more.
        assert_eq!(close_left_open(&db).await.unwrap(), 0);
    }
}
