//! Warnings about Devup24 itself shown above the dashboard (SCR-03-8): this server's own
//! internet connection, and alerts that could not be delivered.

use std::collections::{HashMap, HashSet};

use chrono::{DateTime, Utc};
use sea_orm::{
    ActiveModelTrait, ColumnTrait, EntityTrait, IntoActiveModel, QueryFilter, QueryOrder,
    QuerySelect, Set,
};
use serde::{Deserialize, Serialize};
use vespera::Schema;
use vespera::axum::extract::{Query, State};
use vespera::axum::{Extension, Json};

use crate::auth::CurrentAdmin;
use crate::models::{admin_session, admin_user};
use crate::notify::kind::ChannelKind;
use crate::routes::api::channels::{secret_empty, secret_lost};
use crate::routes::api::keys::{self, ApiKeysQuery};
use crate::services::api_keys::{self, KeyState};
use crate::services::headers::{self, LostHeaders};
use crate::services::page_door;
use crate::services::settings;
use crate::services::two_factor;
use crate::services::update::{self, DISMISSED_KEY, Dismissed, Release, UPDATE_KEY, UpdateCheck};

use crate::engine::check::FAILED;
use crate::engine::probe;
use crate::error::{ApiError, ApiResult};
use crate::models::monitor::MonitorStatus;
use crate::models::notification_channel;
use crate::models::{customer, monitor, notification_log, status_page};
use crate::notify::FINAL_ATTEMPT;
use crate::services::cleanup::{CleanupReason, Outcome};
use crate::utils::AppState;

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct SystemWarnings {
    /// 감시 서버의 인터넷 연결을 확인해 주세요 (red): null when the connection looks fine.
    pub probe: Option<ProbeWarning>,
    /// 알림 N건을 보내지 못했습니다 (orange): null when every alert got through.
    pub delivery: Option<DeliveryWarning>,
    /// Stored secrets that cannot be read any more (orange, of every customer): null when all can.
    pub secrets: Option<SecretsWarning>,
    /// API 키 that expire within 7 days (orange, of every customer): null when none does.
    pub keys: Option<KeysWarning>,
    /// 오래된 기록 정리 was not done for 24 hours (orange, SCR-03-D1): null when it was.
    pub cleanup: Option<CleanupWarning>,
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct CleanupWarning {
    /// The last time it was done; null: never.
    pub cleaned_at: Option<DateTime<Utc>>,
    pub reason: CleanupReason,
}

/// 곧 만료될 API 키 (SCR-03-K1): only those that are on. It goes when they are turned off, deleted
/// or expired.
#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct KeysWarning {
    pub count: usize,
    /// The one that expires first, and whose it is.
    pub name: String,
    pub customer_name: String,
    /// 0 on its last day.
    pub days_left: i64,
    /// Whose they all are: the list opens in 전체 보기 when one is not the chosen customer's.
    pub customer_ids: Vec<i32>,
}

/// The key file is not the one they were stored with: until they are typed again, or the file is
/// put back and the server restarted, these are not checked and do not alert. The same goes for what
/// a 설정 파일 came without (`empty`, SCR-03-D4).
#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct SecretsWarning {
    /// Not checked now; the paused ones will not be once resumed.
    pub monitors: Vec<LostSecret>,
    /// Slack and 잔디, whose webhook it is.
    pub channels: Vec<LostSecret>,
    /// 비공개 상태 페이지 that came without their password: 없는 주소 to visitors.
    pub pages: Vec<LostSecret>,
    /// The mail server's password.
    pub mail: bool,
    /// The asking admin's 2단계 인증: only a recovery code signs in until it is turned off.
    pub two_factor: bool,
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct LostSecret {
    pub id: i32,
    pub customer_name: String,
    pub name: String,
    /// Monitors: which of its headers.
    pub lost: Option<LostHeaders>,
    /// Channels: what of it depends on its kind.
    pub channel_kind: Option<ChannelKind>,
    /// Never here: a 설정 파일 came without it.
    pub empty: bool,
    /// Monitors, 일시 정지: they wait for [재개] as well.
    pub paused: bool,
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
    pub channel_kind: ChannelKind,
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
        channel_kind: ChannelKind::of(&channel),
        channel_name: channel.name,
        other_channels: u32::try_from(channels.len() - 1).unwrap_or(u32::MAX),
        alert_at: latest.alert_at,
    }))
}

/// What this installation can do, for screens that grey out what it cannot.
#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct Capabilities {
    /// Ping needs an ICMP socket; without one 05 shows Ping as '이 서버에서는 쓸 수 없음'.
    pub ping: bool,
}

#[vespera::route(get, path = "/capabilities", tags = ["system"])]
pub async fn capabilities() -> ApiResult<Capabilities> {
    Ok(Json(Capabilities {
        ping: crate::engine::check::ping_available(),
    }))
}

/// SCR-03-8: the two warnings above the dashboard.
#[vespera::route(get, path = "/warnings", tags = ["system"])]
pub async fn warnings(
    State(state): State<AppState>,
    Extension(admin): Extension<CurrentAdmin>,
) -> ApiResult<SystemWarnings> {
    Ok(Json(SystemWarnings {
        probe: probe_warning(&state).await?,
        delivery: delivery_warning(&state).await?,
        secrets: secrets_warning(&state, &admin).await?,
        keys: keys_warning(&state).await?,
        cleanup: cleanup_warning(&state.engine.cleanup().await?, Utc::now()),
    }))
}

fn cleanup_warning(outcome: &Outcome, now: DateTime<Utc>) -> Option<CleanupWarning> {
    let failure = outcome.failure.as_ref().filter(|_| outcome.overdue(now))?;
    Some(CleanupWarning {
        cleaned_at: outcome.succeeded_at,
        reason: failure.reason,
    })
}

pub(super) async fn keys_warning(state: &AppState) -> Result<Option<KeysWarning>, ApiError> {
    let Json(all) = keys::list(
        State(state.clone()),
        Query(ApiKeysQuery { customer_id: None }),
    )
    .await?;
    let mut soon: Vec<_> = all
        .into_iter()
        .filter(|k| k.state == KeyState::On)
        .filter_map(|k| Some((k.days_left?, k)))
        .filter(|(left, _)| *left <= api_keys::WARNED_DAYS)
        .collect();
    soon.sort_by_key(|(left, k)| (*left, k.id));
    let mut customer_ids: Vec<i32> = soon.iter().map(|(_, k)| k.customer_id).collect();
    customer_ids.sort_unstable();
    customer_ids.dedup();
    let count = soon.len();
    let Some((days_left, first)) = soon.into_iter().next() else {
        return Ok(None);
    };
    let customer_name = customer::Entity::find_by_id(first.customer_id)
        .one(&state.db)
        .await?
        .map(|c| c.name)
        .unwrap_or_default();
    Ok(Some(KeysWarning {
        count,
        name: first.name,
        customer_name,
        days_left,
        customer_ids,
    }))
}

async fn secrets_warning(
    state: &AppState,
    admin: &CurrentAdmin,
) -> Result<Option<SecretsWarning>, ApiError> {
    let customers: HashMap<i32, String> = customer::Entity::find()
        .all(&state.db)
        .await?
        .into_iter()
        .map(|c| (c.id, c.name))
        .collect();
    let whose = |id: i32| customers.get(&id).cloned().unwrap_or_default();
    let monitors: Vec<LostSecret> = monitor::Entity::find()
        .order_by_asc(monitor::Column::Name)
        .all(&state.db)
        .await?
        .into_iter()
        .filter_map(|m| {
            let lost = headers::lost(m.request_headers.as_ref())?;
            Some(LostSecret {
                empty: lost.empty,
                paused: m.status == MonitorStatus::Paused,
                lost: Some(lost),
                channel_kind: None,
                id: m.id,
                customer_name: whose(m.customer_id),
                name: m.name,
            })
        })
        .collect();
    let channels: Vec<LostSecret> = notification_channel::Entity::find()
        .order_by_asc(notification_channel::Column::Name)
        .all(&state.db)
        .await?
        .into_iter()
        .filter(secret_lost)
        .map(|c| LostSecret {
            empty: secret_empty(&c),
            paused: false,
            channel_kind: Some(ChannelKind::of(&c)),
            id: c.id,
            customer_name: whose(c.customer_id),
            name: c.name,
            lost: None,
        })
        .collect();
    let mail = settings::smtp(&state.db)
        .await?
        .is_some_and(|s| s.password_lost);
    let two_factor = admin_user::Entity::find_by_id(admin.id)
        .one(&state.db)
        .await?
        .is_some_and(|user| two_factor::secret_lost(&user));
    let pages: Vec<LostSecret> = status_page::Entity::find()
        .filter(status_page::Column::IsPrivate.eq(true))
        .order_by_asc(status_page::Column::Title)
        .all(&state.db)
        .await?
        .into_iter()
        .filter(page_door::no_password)
        .map(|p| LostSecret {
            empty: true,
            paused: false,
            channel_kind: None,
            lost: None,
            id: p.id,
            customer_name: whose(p.customer_id),
            name: p.title,
        })
        .collect();
    let nothing = monitors.is_empty() && channels.is_empty() && pages.is_empty();
    let all_read = nothing && !mail && !two_factor;
    Ok((!all_read).then_some(SecretsWarning {
        monitors,
        channels,
        pages,
        mail,
        two_factor,
    }))
}

/// 새 버전 안내 (SCR-03-10) and the version line under the sidebar.
#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct UpdateView {
    /// This build, e.g. "0.1.0".
    pub current: String,
    /// Latest stable release seen by the last check.
    pub latest: Option<Release>,
    /// latest is newer than this build ("v0.1.0 · 새 버전 있음").
    pub available: bool,
    /// The banner shows: available and not closed (a security release only per session).
    pub show: bool,
    /// The daily check is on (SCR-13 일반).
    pub enabled: bool,
    pub checked_at: Option<DateTime<Utc>>,
    /// Why the last check failed.
    pub error: Option<String>,
}

#[derive(Debug, Deserialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct DismissUpdate {
    /// The version shown in the banner.
    pub version: String,
}

async fn update_view(state: &AppState, admin: &CurrentAdmin) -> Result<UpdateView, ApiError> {
    let check: UpdateCheck = settings::get(&state.db, UPDATE_KEY)
        .await?
        .unwrap_or_default();
    let dismissed: Dismissed = settings::get(&state.db, DISMISSED_KEY)
        .await?
        .unwrap_or_default();
    let session = admin_session::Entity::find_by_id(admin.session_id)
        .one(&state.db)
        .await?;
    let session_dismissed = session.and_then(|s| s.dismissed_update);
    let latest = check.latest.filter(|_| check.enabled);
    Ok(UpdateView {
        current: update::CURRENT.to_string(),
        available: latest
            .as_ref()
            .is_some_and(|r| update::is_newer(&r.version, update::CURRENT)),
        show: update::shows(
            latest.as_ref(),
            dismissed.version.as_deref(),
            session_dismissed.as_deref(),
        ),
        latest,
        enabled: check.enabled,
        checked_at: check.checked_at,
        error: check.error,
    })
}

/// SCR-03-10: whether a newer release is out and whether its banner shows.
#[vespera::route(get, path = "/update", tags = ["system"])]
pub async fn update_status(
    State(state): State<AppState>,
    Extension(admin): Extension<CurrentAdmin>,
) -> ApiResult<UpdateView> {
    Ok(Json(update_view(&state, &admin).await?))
}

/// ✕ on the banner (이 버전 다시 안 보기). A security release is closed for this session only.
#[vespera::route(post, path = "/update/dismiss", tags = ["system"])]
pub async fn dismiss_update(
    State(state): State<AppState>,
    Extension(admin): Extension<CurrentAdmin>,
    Json(input): Json<DismissUpdate>,
) -> ApiResult<UpdateView> {
    let check: UpdateCheck = settings::get(&state.db, UPDATE_KEY)
        .await?
        .unwrap_or_default();
    let security = check
        .latest
        .as_ref()
        .is_some_and(|r| r.security && r.version == input.version);
    if !security {
        settings::put(
            &state.db,
            DISMISSED_KEY,
            &Dismissed {
                version: Some(input.version.clone()),
            },
        )
        .await?;
    }
    if let Some(session) = admin_session::Entity::find_by_id(admin.session_id)
        .one(&state.db)
        .await?
    {
        let mut am = session.into_active_model();
        am.dismissed_update = Set(Some(input.version));
        am.update(&state.db).await?;
    }
    Ok(Json(update_view(&state, &admin).await?))
}

#[derive(Debug, Deserialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct UpdateSettings {
    /// Daily check for a new release (off for servers without internet).
    pub enabled: bool,
}

/// SCR-13 일반: turn the daily check on or off. Off hides the banner and the sidebar note.
#[vespera::route(put, path = "/update", tags = ["system"])]
pub async fn put_update(
    State(state): State<AppState>,
    Extension(admin): Extension<CurrentAdmin>,
    Json(input): Json<UpdateSettings>,
) -> ApiResult<UpdateView> {
    let mut check: UpdateCheck = settings::get(&state.db, UPDATE_KEY)
        .await?
        .unwrap_or_default();
    check.enabled = input.enabled;
    settings::put(&state.db, UPDATE_KEY, &check).await?;
    Ok(Json(update_view(&state, &admin).await?))
}

/// Checks for a new release now (SCR-13 [지금 확인]).
#[vespera::route(post, path = "/update/check", tags = ["system"])]
pub async fn check_update(
    State(state): State<AppState>,
    Extension(admin): Extension<CurrentAdmin>,
) -> ApiResult<UpdateView> {
    let http = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(20))
        .user_agent(concat!("Devup24/", env!("CARGO_PKG_VERSION")))
        .build()
        .map_err(ApiError::internal)?;
    update::check(&state.db, &http).await;
    Ok(Json(update_view(&state, &admin).await?))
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
