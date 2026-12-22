//! Supervises one task per active monitor, persists results and fires alerts.

use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use chrono::{DateTime, Utc};
use sea_orm::sea_query::LockType;
use sea_orm::{
    ActiveEnum, ActiveModelTrait, ColumnTrait, DatabaseConnection, EntityTrait, IntoActiveModel,
    QueryFilter, QueryOrder, QuerySelect, Set, TransactionTrait,
};
use serde::Serialize;
use tokio::sync::{broadcast, mpsc};
use tokio::task::JoinHandle;

use super::check::{
    CheckSpec, Checker, FAILED, HEARTBEAT_FAILED, HEARTBEAT_RECEIVED, JOB_FAILED, Outcome,
    dns_change,
};
use super::probe::{self, Outage};
use super::state::{CertAlert, Transition, cert_alert, held_by_probe, next_state, renotify_due};
use crate::models::monitor::{self, MonitorKind, MonitorStatus};
use crate::models::monitor_event::{self, MonitorEventKind};
use crate::models::system_event::{self, SystemEventKind};
use crate::models::{admin_session, check_result, incident, login_challenge, notification_log};
use crate::notify::{Alert, AlertKind, Notifier};
use crate::services::headers;
use crate::services::settings::{self, RETENTION_KEY, Retention};
use crate::services::{api_requests, login_log, maintenance, summaries};

const MIN_INTERVAL_SECS: u64 = 20;

/// One push from a batch job (SCR-04-3): status=up|down, msg and ping (seconds the job ran).
#[derive(Debug, Clone, Default)]
pub struct Signal {
    pub ok: bool,
    pub note: Option<String>,
    pub duration_seconds: Option<i32>,
}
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
    probe: Mutex<ProbeState>,
}

impl Shared {
    fn forget_failure(&self, monitor_id: i32) {
        self.probe
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
            .failures
            .remove(&monitor_id);
    }
}

/// 감시 서버 인터넷 이상 (SCR-03-8): the suspected outage and each failing monitor's streak.
#[derive(Default)]
struct ProbeState {
    outage: Option<Outage>,
    failures: HashMap<i32, Failure>,
}

/// A monitor's current failure streak as this process saw it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Failure {
    /// When the first failed check of the streak finished.
    pub since: DateTime<Utc>,
    /// 실패 이유 문구 of the latest failed check.
    pub reason: String,
}

enum ProbeChange {
    None,
    /// The outage and the monitors failing in it (their channels get the one warning).
    Started(Outage, Vec<i32>),
    Ended(Outage),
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

    /// Records a push from a batch job. A success applies like a successful check; a job that
    /// reports its own failure (status=down) is an outage at once, whatever the failure threshold.
    pub async fn heartbeat(
        &self,
        m: &monitor::Model,
        signal: Signal,
    ) -> Result<(), sea_orm::DbErr> {
        let outcome = Outcome {
            ok: signal.ok,
            message: Some(
                if signal.ok {
                    HEARTBEAT_RECEIVED
                } else {
                    HEARTBEAT_FAILED
                }
                .to_string(),
            ),
            summary: (!signal.ok).then(|| JOB_FAILED.to_string()),
            note: signal.note,
            duration_seconds: signal.duration_seconds,
            ..Outcome::default()
        };
        if signal.ok {
            apply(&self.shared, m, &outcome).await
        } else {
            let now_down = monitor::Model {
                failure_threshold: 1,
                ..m.clone()
            };
            apply(&self.shared, &now_down, &outcome).await
        }
    }

    pub fn notifier(&self) -> &Notifier {
        &self.shared.notifier
    }

    /// The suspected outage of this server's connection, with each failing monitor's streak
    /// (since when, 실패 이유 문구) for the dashboard warning and its [자세히] window.
    pub fn probe_outage(&self) -> Option<(Outage, HashMap<i32, Failure>)> {
        let state = self
            .shared
            .probe
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        state.outage.clone().map(|o| (o, state.failures.clone()))
    }
}

fn handle(db: DatabaseConnection) -> (EngineHandle, mpsc::UnboundedReceiver<Command>) {
    let (tx, rx) = mpsc::unbounded_channel();
    let (events, _) = broadcast::channel(256);
    let shared = Arc::new(Shared {
        db: db.clone(),
        checker: Checker::default(),
        notifier: Notifier::new(db),
        events: events.clone(),
        probe: Mutex::new(ProbeState::default()),
    });
    (EngineHandle { tx, events, shared }, rx)
}

pub fn start(db: DatabaseConnection) -> EngineHandle {
    let (engine, rx) = handle(db.clone());
    if cfg!(feature = "demo") {
        // The 체험판 watches nothing: its example data stays as it was filled in.
        tokio::spawn(check_on_request(engine.shared.clone(), rx));
        return engine;
    }
    tokio::spawn(supervise(engine.shared.clone(), rx));
    tokio::spawn(crate::services::update::run(db.clone()));
    tokio::spawn(crate::services::page_domain::run(db.clone()));
    tokio::spawn(summaries::fill_in_background(db.clone()));
    let handle = engine.clone();
    tokio::spawn(maintenance::run(db.clone(), move |id| handle.reload(id)));
    tokio::spawn(housekeeping(db));
    engine
}

/// An engine that never checks, for filling in the example data (src/demo.rs) and for tests.
#[cfg(any(test, feature = "demo"))]
pub fn idle(db: DatabaseConnection) -> EngineHandle {
    handle(db).0
}

/// The 체험판's engine: a monitor added, edited or resumed gets its one check (canned, see
/// Checker::run), so it leaves 확인 중 as it would in an install.
async fn check_on_request(shared: Arc<Shared>, mut rx: mpsc::UnboundedReceiver<Command>) {
    while let Some(cmd) = rx.recv().await {
        let Command::Reload(id) = cmd else {
            continue;
        };
        let m = match monitor::Entity::find_by_id(id).one(&shared.db).await {
            Ok(Some(m)) if m.status != MonitorStatus::Paused => m,
            Ok(_) => continue,
            Err(e) => {
                say_err!("[engine] reload {id} failed: {e}");
                continue;
            }
        };
        let last = last_heartbeat(&shared.db, &m).await;
        let outcome = shared.checker.run(&CheckSpec::from(&m), last).await;
        if let Err(e) = apply(&shared, &m, &outcome).await {
            say_err!("[engine] monitor {id} apply failed: {e}");
        }
    }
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
        Err(e) => say_err!("[engine] failed to load monitors: {e}"),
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
                        // A 점검 began: its failures are no sign of an outage of this server.
                        if m.status == MonitorStatus::Maintenance {
                            shared.forget_failure(id);
                        }
                        tasks.insert(
                            id,
                            tokio::spawn(run_monitor(shared.clone(), id, Duration::ZERO)),
                        );
                    }
                    // Paused: once resumed, its failures are counted from the first again.
                    Ok(_) => shared.forget_failure(id),
                    Err(e) => say_err!("[engine] reload {id} failed: {e}"),
                }
            }
        }
        tasks.retain(|_, t| !t.is_finished());
    }
}

/// Hourly: prune old checks (setting, default 90 days), summaries and 발송 기록 (2 years, FR-045),
/// events (1 year) and expired sessions. 장애 이력 is never pruned.
async fn housekeeping(db: DatabaseConnection) {
    let mut tick = tokio::time::interval(Duration::from_secs(3600));
    loop {
        tick.tick().await;
        if let Err(e) = prune(&db).await {
            say_err!("[engine] housekeeping failed: {e}");
        }
    }
}

pub async fn prune(db: &DatabaseConnection) -> Result<(), sea_orm::DbErr> {
    let now = Utc::now();
    let retention: Retention = settings::get(db, RETENTION_KEY).await?.unwrap_or_default();
    let check_cutoff =
        (now - chrono::Duration::days(retention.check_days.clamp(7, 730))).fixed_offset();
    let year = (now - chrono::Duration::days(365)).fixed_offset();
    let two_years = (now - chrono::Duration::days(summaries::KEPT_DAYS)).fixed_offset();
    // Not before all of them are in the summaries: what is deleted cannot be added up later.
    if summaries::is_filled(db).await? {
        check_result::Entity::delete_many()
            .filter(check_result::Column::CheckedAt.lt(check_cutoff))
            .exec(db)
            .await?;
    }
    summaries::prune(db, now).await?;
    monitor_event::Entity::delete_many()
        .filter(monitor_event::Column::OccurredAt.lt(year))
        .exec(db)
        .await?;
    notification_log::Entity::delete_many()
        .filter(notification_log::Column::SentAt.lt(two_years))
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
    Ok(())
}

async fn run_monitor(shared: Arc<Shared>, id: i32, first_delay: Duration) {
    tokio::time::sleep(first_delay).await;
    loop {
        let m = match monitor::Entity::find_by_id(id).one(&shared.db).await {
            Ok(Some(m)) => m,
            Ok(None) => return,
            Err(e) => {
                say_err!("[engine] monitor {id} load failed: {e}");
                tokio::time::sleep(Duration::from_secs(30)).await;
                continue;
            }
        };
        // 확인 멈춤 too: typing the token again reloads it, another key file takes a restart.
        if m.status == MonitorStatus::Paused || headers::stops_checks(&m) {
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
            say_err!("[engine] monitor {id} apply failed: {e}");
        }
        let pause = if m.kind == MonitorKind::Heartbeat {
            let grace = u64::try_from(m.timeout_seconds).unwrap_or(0);
            let from = last.unwrap_or_else(|| m.created_at.with_timezone(&Utc));
            heartbeat_pause(from, interval, Duration::from_secs(grace), Utc::now())
        } else {
            interval
        };
        tokio::time::sleep(pause).await;
    }
}

/// When to look at a batch job again: just after its window (last signal + 예상 주기 + 유예
/// 시간) closes, so a missed signal is caught at 유예 끝 rather than up to a whole interval
/// later. Once the window has closed, each further interval is one more missed 회차.
pub fn heartbeat_pause(
    from: DateTime<Utc>,
    interval: Duration,
    grace: Duration,
    now: DateTime<Utc>,
) -> Duration {
    let closes = chrono::Duration::from_std(interval + grace)
        .ok()
        .and_then(|w| from.checked_add_signed(w));
    let Some(closes) = closes else {
        return interval;
    };
    let left = (closes - now).to_std().unwrap_or(Duration::ZERO);
    if left.is_zero() {
        return interval;
    }
    (left + Duration::from_secs(1)).max(Duration::from_secs(MIN_INTERVAL_SECS))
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

/// Whether both ask the same DNS question, so that their answers can be compared.
pub fn same_lookup(a: &monitor::Model, b: &monitor::Model) -> bool {
    a.kind == b.kind
        && a.target == b.target
        && a.dns_record_type == b.dns_record_type
        && a.dns_resolver == b.dns_resolver
}

/// Persists one outcome atomically, then sends any alerts it caused.
async fn apply(
    shared: &Shared,
    m: &monitor::Model,
    outcome: &Outcome,
) -> Result<(), sea_orm::DbErr> {
    let now = Utc::now();
    let now_tz = now.fixed_offset();
    let mut next = next_state(
        &m.status,
        m.consecutive_failures,
        m.consecutive_successes,
        outcome.ok,
        m.failure_threshold,
        m.recovery_threshold,
    );

    let (held, probe_change) = probe_step(shared, m, &next, outcome, now).await?;
    if held {
        next = held_by_probe(next);
    }

    let cert = match outcome.cert_expires_at {
        Some(exp) => cert_alert(exp, now, &alert_days(m), m.cert_alerted_days),
        None => CertAlert::None,
    };

    // DNS (FR-014): what this lookup answered, and how that differs from the one before. One that
    // answered nothing is a failure of its own and leaves the last answer to compare with.
    let answers = (m.kind == MonitorKind::Dns && !outcome.observed.is_empty())
        .then_some(outcome.observed.as_slice());
    let value_change = answers.and_then(|now| {
        let before = serde_json::from_value::<Vec<String>>(m.dns_answers.clone()?).ok()?;
        dns_change(&before, now)
    });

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
        status: Set(Some(next.status.to_value())),
        summary: Set(outcome.headline()),
        note: Set(outcome.note.clone()),
        duration_seconds: Set(outcome.duration_seconds),
        received: Set(outcome.received.clone()),
        value_change: Set(value_change),
        ..Default::default()
    }
    .insert(&txn)
    .await?;
    summaries::add(
        &txn,
        m.id,
        now,
        outcome.ok,
        m.status == MonitorStatus::Maintenance,
        outcome.latency_ms,
    )
    .await?;

    // Paused or deleted while the check was on its way: its result would open the outage the pause
    // closed, or switch the monitor on again. Asked after the first write, which keeps others out
    // until the commit in SQLite; the lock does that in Postgres.
    let Some(now_is) = monitor::Entity::find_by_id(m.id)
        .filter(monitor::Column::Status.ne(MonitorStatus::Paused))
        .lock(LockType::NoKeyUpdate)
        .one(&txn)
        .await?
    else {
        return txn.rollback().await;
    };
    // A 점검 began or ended meanwhile: judged as before it, the result would undo 점검 중 or bring
    // it back for good. Judged again as things are now, not dropped: a batch job signals once.
    if (now_is.status == MonitorStatus::Maintenance) != (m.status == MonitorStatus::Maintenance) {
        txn.rollback().await?;
        let now_is = monitor::Model {
            failure_threshold: m.failure_threshold,
            ..now_is
        };
        return Box::pin(apply(shared, &now_is, outcome)).await;
    }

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
                && !held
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
        am.cert_issuer = Set(outcome.cert_issuer.clone());
    }
    am.cert_alerted_days = Set(cert_alerted_days);
    // Edited while the lookup was on its way: that asks for something else now.
    if let Some(answers) = answers
        && same_lookup(&now_is, m)
    {
        am.dns_answers = Set(Some(serde_json::json!(answers)));
    }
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
    match probe_change {
        ProbeChange::Started(o, failing) => {
            let alert = Alert::probe_outage(o.since, o.failed, o.total);
            shared.notifier.dispatch_for_monitors(failing, &alert).await;
        }
        ProbeChange::Ended(o) => {
            // 최근 이벤트: 감시 서버 연결 회복 · 지속 N분 (하린 2026-12-21).
            system_event::ActiveModel {
                customer_id: Set(m.customer_id),
                kind: Set(SystemEventKind::ProbeRecovered),
                message: Set(Some(lasted(now - o.since))),
                occurred_at: Set(now_tz),
                ..Default::default()
            }
            .insert(&shared.db)
            .await?;
        }
        ProbeChange::None => {}
    }
    Ok(())
}

/// Re-reads every monitor with this check applied and moves the 감시 서버 인터넷 이상 state.
/// Returns whether this monitor is held (external and the outage is on) and what changed.
async fn probe_step(
    shared: &Shared,
    m: &monitor::Model,
    next: &super::state::Next,
    outcome: &Outcome,
    now: DateTime<Utc>,
) -> Result<(bool, ProbeChange), sea_orm::DbErr> {
    let monitors = monitor::Entity::find().all(&shared.db).await?;

    let mut state = shared
        .probe
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner);
    if outcome.ok {
        state.failures.remove(&m.id);
    } else {
        let reason = outcome.headline().unwrap_or_else(|| FAILED.to_string());
        // A streak already running when this process started is dated from the counters.
        let since = if m.consecutive_failures == 0 {
            now
        } else {
            probe::target_of(m).failing_since.unwrap_or(now)
        };
        state
            .failures
            .entry(m.id)
            .and_modify(|f| f.reason.clone_from(&reason))
            .or_insert(Failure { since, reason });
    }

    let mut targets = Vec::new();
    let mut failing = Vec::new();
    for row in monitors {
        let row = if row.id == m.id {
            monitor::Model {
                status: next.status.clone(),
                consecutive_failures: next.consecutive_failures,
                consecutive_successes: next.consecutive_successes,
                last_checked_at: Some(now.fixed_offset()),
                ..m.clone()
            }
        } else {
            row
        };
        if !probe::is_external(&row) {
            continue;
        }
        let mut target = probe::target_of(&row);
        if target.failing_since.is_some() {
            if let Some(f) = state.failures.get(&row.id) {
                target.failing_since = Some(f.since);
            }
            failing.push(row.id);
        }
        targets.push(target);
    }

    let after = match &state.outage {
        Some(o) => probe::continues(&targets, o.since),
        None => probe::starts(&targets),
    };
    let change = match (state.outage.take(), &after) {
        (None, Some(o)) => ProbeChange::Started(o.clone(), failing),
        (Some(old), None) => ProbeChange::Ended(old),
        _ => ProbeChange::None,
    };
    state.outage = after;
    Ok((state.outage.is_some() && probe::is_external(m), change))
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
    use crate::models::monitor::MonitorStatus;
    use chrono::Duration;

    #[tokio::test]
    async fn a_check_is_added_up_as_it_is_stored() {
        use super::*;
        use crate::services::summaries::testing;
        let db = testing::db().await;
        let m = testing::monitor(&db).await;
        let engine = handle(db.clone()).0;
        let done = Signal {
            ok: true,
            ..Signal::default()
        };
        engine.heartbeat(&m, done.clone()).await.unwrap();
        engine.heartbeat(&m, Signal::default()).await.unwrap();
        let mut am = m.clone().into_active_model();
        am.status = Set(MonitorStatus::Maintenance);
        let in_maintenance = am.update(&db).await.unwrap();
        engine.heartbeat(&in_maintenance, done).await.unwrap();
        let counts = summaries::since(&db, m.id, Utc::now() - Duration::from_secs(3600))
            .await
            .unwrap();
        assert_eq!((counts.ok, counts.failed, counts.maintenance), (1, 1, 1));
    }

    /// 값 바뀜 (FR-014) is told on the check that saw it, whatever failed in between.
    #[tokio::test]
    async fn a_dns_answer_is_compared_with_the_one_before() {
        use super::*;
        use crate::services::summaries::testing;
        let db = testing::db().await;
        let mut am = testing::monitor(&db).await.into_active_model();
        am.kind = Set(MonitorKind::Dns);
        am.target = Set(Some("example.com".to_string()));
        let asked = am.update(&db).await.unwrap();
        let engine = handle(db.clone()).0;
        let now_is = || async {
            monitor::Entity::find_by_id(asked.id)
                .one(&db)
                .await
                .unwrap()
                .unwrap()
        };
        let looked = |answers: &[&str]| Outcome {
            ok: !answers.is_empty(),
            observed: answers.iter().map(|a| (*a).to_string()).collect(),
            ..Outcome::default()
        };
        for answers in [
            &["203.0.113.7", "203.0.113.8"][..],
            &["203.0.113.8", "203.0.113.7"],
            &[],
            &["203.0.113.8", "203.0.113.10"],
            &["203.0.113.8", "203.0.113.10"],
        ] {
            apply(&engine.shared, &now_is().await, &looked(answers))
                .await
                .unwrap();
        }
        let changes: Vec<Option<String>> = check_result::Entity::find()
            .order_by_asc(check_result::Column::Id)
            .all(&db)
            .await
            .unwrap()
            .into_iter()
            .map(|r| r.value_change)
            .collect();
        let told = Some("203.0.113.7 → 203.0.113.10".to_string());
        assert_eq!(changes, [None, None, None, told, None]);

        // Asked for something else while the lookup was on its way: that answer is not kept.
        let mut am = now_is().await.into_active_model();
        am.target = Set(Some("example.org".to_string()));
        am.dns_answers = Set(None);
        am.update(&db).await.unwrap();
        apply(&engine.shared, &asked, &looked(&["203.0.113.8"]))
            .await
            .unwrap();
        assert_eq!(now_is().await.dns_answers, None);
    }

    /// Its token cannot be read (another secret.key): not one check until it is typed again, and
    /// the outage going on stays as it is.
    #[rstest::rstest]
    #[case::token_lost("enc:v1:AAAA", 0)]
    #[case::token_read("Bearer x", 1)]
    #[tokio::test]
    async fn a_monitor_without_its_token_is_not_checked(#[case] stored: &str, #[case] checks: u64) {
        use super::*;
        use crate::services::summaries::testing;
        use sea_orm::PaginatorTrait;
        let db = testing::db().await;
        let m = testing::monitor(&db).await;
        let id = m.id;
        let mut am = m.into_active_model();
        am.kind = Set(MonitorKind::Http);
        am.target = Set(Some("not an address".to_string()));
        am.status = Set(MonitorStatus::Down);
        am.request_headers = Set(Some(serde_json::json!({ "Authorization": stored })));
        am.update(&db).await.unwrap();
        incident::ActiveModel {
            monitor_id: Set(id),
            started_at: Set(Utc::now().fixed_offset()),
            ..Default::default()
        }
        .insert(&db)
        .await
        .unwrap();
        let engine = handle(db.clone()).0;
        // Returns at once without a token; else it goes on, one check in.
        let once = run_monitor(engine.shared.clone(), id, Duration::ZERO);
        let ended = tokio::time::timeout(Duration::from_secs(2), once)
            .await
            .is_ok();
        assert_eq!(ended, checks == 0);
        assert_eq!(
            check_result::Entity::find().count(&db).await.unwrap(),
            checks
        );
        let open = incident::Entity::find().one(&db).await.unwrap().unwrap();
        assert_eq!((open.resolved_at, open.last_notified_at), (None, None));
    }

    /// The check was on its way when the monitor was paused (or deleted): nothing of it is kept.
    #[rstest::rstest]
    #[case::paused(true)]
    #[case::deleted(false)]
    #[tokio::test]
    async fn a_check_that_ends_after_the_pause_changes_nothing(#[case] paused: bool) {
        use super::*;
        use crate::services::summaries::testing;
        use sea_orm::PaginatorTrait;
        let db = testing::db().await;
        let before = testing::monitor(&db).await;
        if paused {
            let mut am = before.clone().into_active_model();
            am.status = Set(MonitorStatus::Paused);
            am.update(&db).await.unwrap();
        } else {
            monitor::Entity::delete_by_id(before.id)
                .exec(&db)
                .await
                .unwrap();
        }
        let engine = handle(db.clone()).0;
        let sent = engine.heartbeat(&before, Signal::default()).await;
        // A deleted monitor's check has no row to belong to.
        assert_eq!(sent.is_ok(), paused);
        let status = monitor::Entity::find()
            .one(&db)
            .await
            .unwrap()
            .map(|m| m.status);
        assert_eq!(status, paused.then_some(MonitorStatus::Paused));
        assert_eq!(incident::Entity::find().count(&db).await.unwrap(), 0);
        assert_eq!(check_result::Entity::find().count(&db).await.unwrap(), 0);
    }

    /// A 점검 began (or ended) while the check was on its way: the result is kept, and judged by
    /// what the monitor is now.
    #[rstest::rstest]
    #[case::began(MonitorStatus::Up, MonitorStatus::Maintenance, 0)]
    #[case::ended(MonitorStatus::Maintenance, MonitorStatus::Pending, 1)]
    #[tokio::test]
    async fn a_check_across_the_edge_of_a_maintenance(
        #[case] was: MonitorStatus,
        #[case] is: MonitorStatus,
        #[case] outages: u64,
    ) {
        use super::*;
        use crate::services::summaries::testing;
        use sea_orm::PaginatorTrait;
        let db = testing::db().await;
        let mut before = testing::monitor(&db).await;
        let mut am = before.clone().into_active_model();
        am.status = Set(is.clone());
        am.update(&db).await.unwrap();
        before.status = was;
        let engine = handle(db.clone()).0;
        // 실패를 알린 배치 작업: an outage at once, unless it is 점검 중.
        engine.heartbeat(&before, Signal::default()).await.unwrap();
        let kept = check_result::Entity::find()
            .one(&db)
            .await
            .unwrap()
            .unwrap();
        assert_eq!(kept.in_maintenance, is == MonitorStatus::Maintenance);
        assert_eq!(check_result::Entity::find().count(&db).await.unwrap(), 1);
        assert_eq!(incident::Entity::find().count(&db).await.unwrap(), outages);
        let status = monitor::Entity::find()
            .one(&db)
            .await
            .unwrap()
            .unwrap()
            .status;
        let expected = if outages == 0 {
            is
        } else {
            MonitorStatus::Down
        };
        assert_eq!(status, expected);
    }

    /// 원본 보관 기간 (90 days) takes the checks, not the days they made; two years take those too.
    #[tokio::test]
    async fn pruning_keeps_the_days_of_deleted_checks() {
        use super::*;
        use crate::services::summaries::testing;
        use sea_orm::PaginatorTrait;
        let db = testing::db().await;
        let m = testing::monitor(&db).await;
        let now = Utc::now();
        let ago = |days| now - chrono::Duration::days(days);
        for days in [1, 100, 800] {
            testing::check(&db, m.id, ago(days), Some(120), false).await;
        }
        incident::ActiveModel {
            monitor_id: Set(m.id),
            started_at: Set(ago(800).fixed_offset()),
            resolved_at: Set(Some(ago(799).fixed_offset())),
            ..Default::default()
        }
        .insert(&db)
        .await
        .unwrap();
        prune(&db).await.unwrap();
        assert_eq!(check_result::Entity::find().count(&db).await.unwrap(), 3);
        assert_eq!(summaries::fill(&db).await.unwrap(), 1);
        prune(&db).await.unwrap();
        assert_eq!(check_result::Entity::find().count(&db).await.unwrap(), 1);
        assert_eq!(incident::Entity::find().count(&db).await.unwrap(), 1);
        let counts = summaries::since(&db, m.id, ago(1000)).await.unwrap();
        assert_eq!((counts.ok, counts.latency_sum), (2, 240));
    }

    #[test]
    fn outage_length_reads_like_the_design() {
        assert_eq!(lasted(Duration::seconds(40)), "지속 1분 미만");
        assert_eq!(lasted(Duration::minutes(4)), "지속 4분");
        assert_eq!(lasted(Duration::minutes(60)), "지속 1시간");
        assert_eq!(lasted(Duration::minutes(80)), "지속 1시간 20분");
    }

    #[test]
    fn a_batch_job_is_looked_at_again_when_its_window_closes() {
        use super::heartbeat_pause;
        use std::time::Duration as Std;
        let signal = chrono::Utc::now();
        let day = Std::from_secs(86_400);
        let hour = Std::from_secs(3600);
        // Signal at 03:12, 하루 + 1시간: next look just after 04:12 tomorrow, not 24 hours on.
        let now = signal + Duration::hours(2);
        assert_eq!(
            heartbeat_pause(signal, day, hour, now),
            Std::from_secs(23 * 3600 + 1)
        );
        // Window already closed: one more missed 회차 per interval.
        let late = signal + Duration::hours(26);
        assert_eq!(heartbeat_pause(signal, day, hour, late), day);
        // Never sooner than the engine minimum.
        let edge = signal + Duration::seconds(86_400 + 3600 - 2);
        assert_eq!(heartbeat_pause(signal, day, hour, edge), Std::from_secs(20));
    }
}
