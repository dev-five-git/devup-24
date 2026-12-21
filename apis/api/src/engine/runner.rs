//! Supervises one task per active monitor, persists results and fires alerts.

use std::collections::HashMap;
use std::sync::Arc;
use std::time::Duration;

use chrono::{DateTime, Utc};
use sea_orm::{
    ActiveModelTrait, ColumnTrait, DatabaseConnection, EntityTrait, IntoActiveModel, QueryFilter,
    QueryOrder, Set, TransactionTrait,
};
use serde::Serialize;
use tokio::sync::{broadcast, mpsc};
use tokio::task::JoinHandle;

use super::check::{CheckSpec, Checker, HEARTBEAT_RECEIVED, Outcome};
use super::state::{CertAlert, Transition, cert_alert, next_state, renotify_due};
use crate::models::monitor::{self, MonitorKind, MonitorStatus};
use crate::models::monitor_event::{self, MonitorEventKind};
use crate::models::{admin_session, check_result, incident, notification_log};
use crate::notify::{Alert, AlertKind, Notifier};
use crate::services::settings::{self, RETENTION_KEY, Retention};

const MIN_INTERVAL_SECS: u64 = 20;
const DEFAULT_CERT_ALERT_DAYS: [i32; 3] = [30, 14, 7];

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct EngineEvent {
    pub monitor_id: i32,
    pub customer_id: i32,
    pub status: MonitorStatus,
    pub ok: bool,
    pub latency_ms: Option<i32>,
    pub checked_at: DateTime<Utc>,
}

#[derive(Debug)]
enum Command {
    Reload(i32),
    Remove(i32),
}

/// Cheap to clone; handed to API handlers so edits take effect immediately.
#[derive(Clone)]
pub struct EngineHandle {
    tx: mpsc::UnboundedSender<Command>,
    events: broadcast::Sender<EngineEvent>,
    shared: Arc<Shared>,
}

struct Shared {
    db: DatabaseConnection,
    checker: Checker,
    notifier: Notifier,
    events: broadcast::Sender<EngineEvent>,
}

impl EngineHandle {
    /// Re-read the monitor and restart (or stop, when paused) its schedule.
    pub fn reload(&self, monitor_id: i32) {
        let _ = self.tx.send(Command::Reload(monitor_id));
    }

    pub fn remove(&self, monitor_id: i32) {
        let _ = self.tx.send(Command::Remove(monitor_id));
    }

    pub fn subscribe(&self) -> broadcast::Receiver<EngineEvent> {
        self.events.subscribe()
    }

    /// Runs one check now without saving it (SCR-05 "지금 시험").
    pub async fn check_once(&self, spec: &CheckSpec) -> Outcome {
        self.shared.checker.run(spec, None).await
    }

    /// Records a push from a batch job and applies it like a successful check.
    pub async fn heartbeat(&self, m: &monitor::Model) -> Result<(), sea_orm::DbErr> {
        let outcome = Outcome {
            ok: true,
            message: Some(HEARTBEAT_RECEIVED.to_string()),
            ..Outcome::default()
        };
        apply(&self.shared, m, &outcome).await
    }

    pub fn notifier(&self) -> &Notifier {
        &self.shared.notifier
    }
}

pub fn start(db: DatabaseConnection) -> EngineHandle {
    let (tx, rx) = mpsc::unbounded_channel();
    let (events, _) = broadcast::channel(256);
    let shared = Arc::new(Shared {
        db: db.clone(),
        checker: Checker::default(),
        notifier: Notifier::new(db.clone()),
        events: events.clone(),
    });
    tokio::spawn(supervise(shared.clone(), rx));
    tokio::spawn(housekeeping(db));
    EngineHandle { tx, events, shared }
}

async fn supervise(shared: Arc<Shared>, mut rx: mpsc::UnboundedReceiver<Command>) {
    let mut tasks: HashMap<i32, JoinHandle<()>> = HashMap::new();

    match monitor::Entity::find()
        .filter(monitor::Column::Status.ne(MonitorStatus::Paused))
        .all(&shared.db)
        .await
    {
        Ok(monitors) => {
            let count = monitors.len().max(1) as u64;
            for (i, m) in monitors.into_iter().enumerate() {
                // Spread the first checks over ~10 s so a restart does not burst.
                let delay = Duration::from_millis(10_000 * i as u64 / count);
                tasks.insert(m.id, tokio::spawn(run_monitor(shared.clone(), m.id, delay)));
            }
        }
        Err(e) => eprintln!("[engine] failed to load monitors: {e}"),
    }

    while let Some(cmd) = rx.recv().await {
        match cmd {
            Command::Remove(id) => {
                if let Some(t) = tasks.remove(&id) {
                    t.abort();
                }
            }
            Command::Reload(id) => {
                if let Some(t) = tasks.remove(&id) {
                    t.abort();
                }
                match monitor::Entity::find_by_id(id).one(&shared.db).await {
                    Ok(Some(m)) if m.status != MonitorStatus::Paused => {
                        tasks.insert(
                            id,
                            tokio::spawn(run_monitor(shared.clone(), id, Duration::ZERO)),
                        );
                    }
                    Ok(_) => {}
                    Err(e) => eprintln!("[engine] reload {id} failed: {e}"),
                }
            }
        }
        tasks.retain(|_, t| !t.is_finished());
    }
}

/// Hourly: prune old checks (setting, default 90 days), old events/logs (1 year), expired sessions.
async fn housekeeping(db: DatabaseConnection) {
    let mut tick = tokio::time::interval(Duration::from_secs(3600));
    loop {
        tick.tick().await;
        if let Err(e) = prune(&db).await {
            eprintln!("[engine] housekeeping failed: {e}");
        }
    }
}

pub async fn prune(db: &DatabaseConnection) -> Result<(), sea_orm::DbErr> {
    let now = Utc::now();
    let retention: Retention = settings::get(db, RETENTION_KEY).await?.unwrap_or_default();
    let check_cutoff =
        (now - chrono::Duration::days(retention.check_days.clamp(7, 730))).fixed_offset();
    let year = (now - chrono::Duration::days(365)).fixed_offset();
    check_result::Entity::delete_many()
        .filter(check_result::Column::CheckedAt.lt(check_cutoff))
        .exec(db)
        .await?;
    monitor_event::Entity::delete_many()
        .filter(monitor_event::Column::OccurredAt.lt(year))
        .exec(db)
        .await?;
    notification_log::Entity::delete_many()
        .filter(notification_log::Column::SentAt.lt(year))
        .exec(db)
        .await?;
    admin_session::Entity::delete_many()
        .filter(admin_session::Column::ExpiresAt.lt(now.fixed_offset()))
        .exec(db)
        .await?;
    Ok(())
}

async fn run_monitor(shared: Arc<Shared>, id: i32, first_delay: Duration) {
    tokio::time::sleep(first_delay).await;
    loop {
        let m = match monitor::Entity::find_by_id(id).one(&shared.db).await {
            Ok(Some(m)) => m,
            Ok(None) => return,
            Err(e) => {
                eprintln!("[engine] monitor {id} load failed: {e}");
                tokio::time::sleep(Duration::from_secs(30)).await;
                continue;
            }
        };
        if m.status == MonitorStatus::Paused {
            return;
        }
        let interval = Duration::from_secs(
            u64::try_from(m.interval_seconds)
                .unwrap_or(60)
                .max(MIN_INTERVAL_SECS),
        );
        let last = last_heartbeat(&shared.db, &m).await;
        let outcome = shared.checker.run(&CheckSpec::from(&m), last).await;
        if let Err(e) = apply(&shared, &m, &outcome).await {
            eprintln!("[engine] monitor {id} apply failed: {e}");
        }
        tokio::time::sleep(interval).await;
    }
}

async fn last_heartbeat(db: &DatabaseConnection, m: &monitor::Model) -> Option<DateTime<Utc>> {
    if m.kind != MonitorKind::Heartbeat {
        return None;
    }
    crate::services::last_signal_at(db, m.id)
        .await
        .ok()
        .flatten()
}

fn alert_days(m: &monitor::Model) -> Vec<i32> {
    m.cert_expiry_alert_days
        .as_ref()
        .and_then(|v| serde_json::from_value::<Vec<i32>>(v.clone()).ok())
        .unwrap_or_else(|| DEFAULT_CERT_ALERT_DAYS.to_vec())
}

/// Persists one outcome atomically, then sends any alerts it caused.
async fn apply(
    shared: &Shared,
    m: &monitor::Model,
    outcome: &Outcome,
) -> Result<(), sea_orm::DbErr> {
    let now = Utc::now();
    let now_tz = now.fixed_offset();
    let next = next_state(
        &m.status,
        m.consecutive_failures,
        m.consecutive_successes,
        outcome.ok,
        m.failure_threshold,
        m.recovery_threshold,
    );

    let cert = match outcome.cert_expires_at {
        Some(exp) => cert_alert(exp, now, &alert_days(m), m.cert_alerted_days),
        None => CertAlert::None,
    };

    let mut alerts: Vec<Alert> = Vec::new();
    let txn = shared.db.begin().await?;

    check_result::ActiveModel {
        monitor_id: Set(m.id),
        checked_at: Set(now_tz),
        ok: Set(outcome.ok),
        latency_ms: Set(outcome.latency_ms),
        status_code: Set(outcome.status_code),
        message: Set(outcome.message.clone()),
        in_maintenance: Set(m.status == MonitorStatus::Maintenance),
        ..Default::default()
    }
    .insert(&txn)
    .await?;

    let open_incident = incident::Entity::find()
        .filter(incident::Column::MonitorId.eq(m.id))
        .filter(incident::Column::ResolvedAt.is_null())
        .order_by_desc(incident::Column::StartedAt)
        .one(&txn)
        .await?;

    let headline = outcome.headline();
    match next.transition {
        Transition::WentDown => {
            let inc = incident::ActiveModel {
                monitor_id: Set(m.id),
                started_at: Set(now_tz),
                cause: Set(headline.clone()),
                last_notified_at: Set(Some(now_tz)),
                ..Default::default()
            }
            .insert(&txn)
            .await?;
            event(&txn, m, MonitorEventKind::Down, headline.clone()).await?;
            alerts.push(Alert::for_monitor(
                AlertKind::Down,
                m,
                headline.clone(),
                Some(inc.id),
            ));
        }
        Transition::Recovered => {
            let mut down_for = chrono::Duration::zero();
            let mut incident_id = None;
            if let Some(inc) = open_incident {
                down_for = now - inc.started_at.with_timezone(&Utc);
                incident_id = Some(inc.id);
                let mut am = inc.into_active_model();
                am.resolved_at = Set(Some(now_tz));
                am.updated_at = Set(Some(now_tz));
                am.update(&txn).await?;
            }
            event(&txn, m, MonitorEventKind::Up, Some(lasted(down_for))).await?;
            alerts.push(Alert::for_monitor(
                AlertKind::Up { down_for },
                m,
                headline.clone(),
                incident_id,
            ));
        }
        Transition::None => {
            if next.status == MonitorStatus::Down
                && let Some(inc) = open_incident
            {
                let last = inc.last_notified_at.map(|t| t.with_timezone(&Utc));
                if renotify_due(last, now, m.renotify_minutes) {
                    let down_for = now - inc.started_at.with_timezone(&Utc);
                    let incident_id = inc.id;
                    let mut am = inc.into_active_model();
                    am.last_notified_at = Set(Some(now_tz));
                    am.update(&txn).await?;
                    alerts.push(Alert::for_monitor(
                        AlertKind::Renotify { down_for },
                        m,
                        headline.clone(),
                        Some(incident_id),
                    ));
                }
            }
        }
    }

    let mut cert_alerted_days = m.cert_alerted_days;
    match cert {
        CertAlert::Alert { days, days_left } => {
            cert_alerted_days = Some(days);
            let msg = format!("인증서 만료까지 {days_left}일");
            event(&txn, m, MonitorEventKind::CertExpiring, Some(msg.clone())).await?;
            alerts.push(Alert::for_monitor(
                AlertKind::CertExpiring { days_left },
                m,
                Some(msg),
                None,
            ));
        }
        CertAlert::Reset => cert_alerted_days = None,
        CertAlert::None => {}
    }

    let mut am = m.clone().into_active_model();
    am.status = Set(next.status.clone());
    am.consecutive_failures = Set(next.consecutive_failures);
    am.consecutive_successes = Set(next.consecutive_successes);
    am.last_checked_at = Set(Some(now_tz));
    am.last_latency_ms = Set(outcome.latency_ms);
    if outcome.cert_expires_at.is_some() {
        am.cert_expires_at = Set(outcome.cert_expires_at.map(|t| t.fixed_offset()));
    }
    am.cert_alerted_days = Set(cert_alerted_days);
    am.update(&txn).await?;

    txn.commit().await?;

    let _ = shared.events.send(EngineEvent {
        monitor_id: m.id,
        customer_id: m.customer_id,
        status: next.status,
        ok: outcome.ok,
        latency_ms: outcome.latency_ms,
        checked_at: now,
    });
    for alert in &alerts {
        shared.notifier.dispatch(&shared.db, alert).await;
    }
    Ok(())
}

/// "지속 4분", "지속 1시간 20분", "지속 1분 미만": how long an outage lasted (SCR-03 최근 이벤트).
pub fn lasted(d: chrono::Duration) -> String {
    let minutes = d.num_minutes();
    if minutes < 1 {
        return "지속 1분 미만".to_string();
    }
    let (h, m) = (minutes / 60, minutes % 60);
    match (h, m) {
        (0, m) => format!("지속 {m}분"),
        (h, 0) => format!("지속 {h}시간"),
        (h, m) => format!("지속 {h}시간 {m}분"),
    }
}

async fn event<C: sea_orm::ConnectionTrait>(
    db: &C,
    m: &monitor::Model,
    kind: MonitorEventKind,
    message: Option<String>,
) -> Result<(), sea_orm::DbErr> {
    monitor_event::ActiveModel {
        customer_id: Set(m.customer_id),
        monitor_id: Set(m.id),
        kind: Set(kind),
        message: Set(message),
        occurred_at: Set(Utc::now().fixed_offset()),
        ..Default::default()
    }
    .insert(db)
    .await?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::lasted;
    use chrono::Duration;

    #[test]
    fn outage_length_reads_like_the_design() {
        assert_eq!(lasted(Duration::seconds(40)), "지속 1분 미만");
        assert_eq!(lasted(Duration::minutes(4)), "지속 4분");
        assert_eq!(lasted(Duration::minutes(60)), "지속 1시간");
        assert_eq!(lasted(Duration::minutes(80)), "지속 1시간 20분");
    }
}
