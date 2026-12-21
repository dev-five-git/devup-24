//! Warnings about Devup24 itself shown above the dashboard (SCR-03-8): this server's own
//! internet connection, and alerts that could not be delivered.

use std::collections::{HashMap, HashSet};

use chrono::{DateTime, Utc};
use sea_orm::{ColumnTrait, EntityTrait, QueryFilter, QueryOrder, QuerySelect};
use serde::Serialize;
use vespera::Schema;
use vespera::axum::Json;
use vespera::axum::extract::State;

use crate::engine::check::FAILED;
use crate::engine::probe;
use crate::error::{ApiError, ApiResult};
use crate::models::notification_channel::{self, NotificationKind};
use crate::models::{monitor, notification_log};
use crate::notify::FINAL_ATTEMPT;
use crate::utils::AppState;

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct SystemWarnings {
    /// 감시 서버의 인터넷 연결을 확인해 주세요 (red): null when the connection looks fine.
    pub probe: Option<ProbeWarning>,
    /// 알림 N건을 보내지 못했습니다 (orange): null when every alert got through.
    pub delivery: Option<DeliveryWarning>,
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct ProbeWarning {
    /// When the external monitors began failing together.
    pub since: DateTime<Utc>,
    pub failed: u32,
    pub total: u32,
    /// [자세히] window: name, 실패 시각, 이유.
    pub monitors: Vec<FailedTarget>,
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct FailedTarget {
    pub id: i32,
    pub name: String,
    pub failed_at: DateTime<Utc>,
    pub reason: String,
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct DeliveryWarning {
    /// Alerts whose three attempts all failed, on channels that have not sent since.
    pub count: u32,
    /// The most recent of them.
    pub channel_kind: NotificationKind,
    pub channel_name: String,
    /// Other channels with such failures ("Slack #장애알림 외 1곳").
    pub other_channels: u32,
    /// When that alert was raised.
    pub alert_at: DateTime<Utc>,
}

/// A final failed attempt: channel, when it was tried and when the alert was raised.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct FinalFailure {
    pub channel_id: i32,
    pub sent_at: DateTime<Utc>,
    pub alert_at: DateTime<Utc>,
}

/// Failures still standing: the channel has not delivered anything (an alert or
/// [시험 보내기]) after them. Newest first.
pub fn unresolved(
    mut failures: Vec<FinalFailure>,
    last_success: &HashMap<i32, DateTime<Utc>>,
) -> Vec<FinalFailure> {
    failures.retain(|f| {
        last_success
            .get(&f.channel_id)
            .is_none_or(|ok| *ok < f.sent_at)
    });
    failures.sort_by_key(|f| std::cmp::Reverse(f.alert_at));
    failures
}

async fn probe_warning(state: &AppState) -> Result<Option<ProbeWarning>, ApiError> {
    let Some((outage, failures)) = state.engine.probe_outage() else {
        return Ok(None);
    };
    let mut monitors: Vec<FailedTarget> = monitor::Entity::find()
        .all(&state.db)
        .await?
        .into_iter()
        .filter(probe::is_external)
        .filter_map(|m| {
            let estimated = probe::target_of(&m).failing_since?;
            let seen = failures.get(&m.id);
            Some(FailedTarget {
                failed_at: seen.map_or(estimated, |f| f.since),
                reason: seen.map_or_else(|| FAILED.to_string(), |f| f.reason.clone()),
                id: m.id,
                name: m.name,
            })
        })
        .collect();
    monitors.sort_by(|a, b| a.failed_at.cmp(&b.failed_at).then(a.name.cmp(&b.name)));
    Ok(Some(ProbeWarning {
        since: outage.since,
        failed: u32::try_from(outage.failed).unwrap_or(u32::MAX),
        total: u32::try_from(outage.total).unwrap_or(u32::MAX),
        monitors,
    }))
}

async fn delivery_warning(state: &AppState) -> Result<Option<DeliveryWarning>, ApiError> {
    let failures: Vec<FinalFailure> = notification_log::Entity::find()
        .filter(notification_log::Column::Success.eq(false))
        .filter(notification_log::Column::Attempt.eq(FINAL_ATTEMPT))
        .filter(notification_log::Column::ChannelId.is_not_null())
        .all(&state.db)
        .await?
        .into_iter()
        .filter_map(|l| {
            let sent_at = l.sent_at.with_timezone(&Utc);
            Some(FinalFailure {
                channel_id: l.channel_id?,
                sent_at,
                alert_at: l.alert_at.map_or(sent_at, |a| a.with_timezone(&Utc)),
            })
        })
        .collect();
    if failures.is_empty() {
        return Ok(None);
    }
    let ids: HashSet<i32> = failures.iter().map(|f| f.channel_id).collect();
    let last_success: HashMap<i32, DateTime<Utc>> = notification_log::Entity::find()
        .filter(notification_log::Column::Success.eq(true))
        .filter(notification_log::Column::ChannelId.is_in(ids.iter().copied()))
        .order_by_asc(notification_log::Column::SentAt)
        .select_only()
        .column(notification_log::Column::ChannelId)
        .column(notification_log::Column::SentAt)
        .into_tuple::<(Option<i32>, sea_orm::prelude::DateTimeWithTimeZone)>()
        .all(&state.db)
        .await?
        .into_iter()
        .filter_map(|(id, at)| Some((id?, at.with_timezone(&Utc))))
        .collect();
    let standing = unresolved(failures, &last_success);
    let Some(latest) = standing.first() else {
        return Ok(None);
    };
    let Some(channel) = notification_channel::Entity::find_by_id(latest.channel_id)
        .one(&state.db)
        .await?
    else {
        return Ok(None);
    };
    let channels: HashSet<i32> = standing.iter().map(|f| f.channel_id).collect();
    Ok(Some(DeliveryWarning {
        count: u32::try_from(standing.len()).unwrap_or(u32::MAX),
        channel_kind: channel.kind,
        channel_name: channel.name,
        other_channels: u32::try_from(channels.len() - 1).unwrap_or(u32::MAX),
        alert_at: latest.alert_at,
    }))
}

/// SCR-03-8: the two warnings above the dashboard.
#[vespera::route(get, path = "/warnings", tags = ["system"])]
pub async fn warnings(State(state): State<AppState>) -> ApiResult<SystemWarnings> {
    Ok(Json(SystemWarnings {
        probe: probe_warning(&state).await?,
        delivery: delivery_warning(&state).await?,
    }))
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::TimeZone;

    fn at(min: u32) -> DateTime<Utc> {
        Utc.with_ymd_and_hms(2026, 12, 21, 5, min, 0).unwrap()
    }

    fn failure(channel_id: i32, alert: u32) -> FinalFailure {
        FinalFailure {
            channel_id,
            sent_at: at(alert + 5),
            alert_at: at(alert),
        }
    }

    #[test]
    fn a_later_delivery_clears_the_channel() {
        let failures = vec![failure(1, 3), failure(2, 10), failure(1, 20)];
        let none = HashMap::new();
        assert_eq!(
            unresolved(failures.clone(), &none),
            vec![failure(1, 20), failure(2, 10), failure(1, 3)]
        );
        // Channel 1 sent something at :15 — only its :20 failure still stands.
        let sent = HashMap::from([(1, at(15))]);
        assert_eq!(
            unresolved(failures.clone(), &sent),
            vec![failure(1, 20), failure(2, 10)]
        );
        // [시험 보내기] on both after everything clears the warning.
        let both = HashMap::from([(1, at(40)), (2, at(40))]);
        assert!(unresolved(failures, &both).is_empty());
    }
}
