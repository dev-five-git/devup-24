//! The 체험판 API: "cargo run --features demo" serves the real routes over example data kept in
//! memory, dated from now so 'N시간째', the graphs and the 90-day bars stay current. It is what
//! demo/build.sh saves as the static 체험판, and a ready back end for working on the screens.
//! Nothing is watched, sent or fetched (engine::start, Checker::run, notify, services::update).
//!
//! What a person would enter goes through the routes' own functions (channels, monitors, the
//! status page, its notices), so it follows their rules. The past goes in as models: 90 days of
//! checks, one per interval with no gaps, and the outages, events and sent alerts that belong to
//! them, so every 가용률 and 평균 on the screens follows from the same rows.
//!
//! DEVUP24_DEMO_NOW=<ms>: the moment the data stands at (default: now).
//! DEVUP24_DEMO_SETUP=1: starts before 처음 설정 instead, with nothing filled in.

use std::collections::HashMap;

use chrono::{DateTime, Datelike, Duration, FixedOffset, NaiveTime, TimeZone, Timelike, Utc};
use sea_orm::{
    ActiveEnum, ActiveModelTrait, ColumnTrait, ConnectionTrait, DatabaseConnection, EntityTrait,
    IntoActiveModel, QueryFilter, QueryOrder, Set, TransactionTrait,
};
use vespera::Validated;
use vespera::axum::Json;
use vespera::axum::extract::{Path, State};

use crate::auth;
use crate::auth::sha256_hex;
use crate::config::Config;
use crate::engine::{self, check::JsonOperator, check::KeywordRule};
use crate::error::ApiError;
use crate::models::api_key::{self, ApiKeyRole};
use crate::models::monitor::{self, DnsRecordType, MonitorKind, MonitorStatus};
use crate::models::monitor_event::{self, MonitorEventKind};
use crate::models::notification_channel;
use crate::models::notification_log::{self, NotificationEvent};
use crate::models::status_notice::{self, NoticeState};
use crate::models::{
    admin_user, check_result, customer, incident, maintenance, maintenance_turn,
    maintenance_turn_monitor, status_notice_update,
};
use crate::notify::kind::ChannelKind;
use crate::routes::api::channels::{self, ChannelInput};
use crate::routes::api::maintenances::{self, MaintenanceInput, Repeat};
use crate::routes::api::monitors::{self, MonitorInput};
use crate::routes::api::notices::{self, NoticeUpdateInput};
use crate::routes::api::setup::DEFAULT_CUSTOMER_NAME;
use crate::routes::api::status_pages::{self, NoticeInput, PageMonitor, StatusPageInput};
use crate::services::api_keys;
use crate::services::settings::{self, GENERAL_KEY, General, SmtpSecurity, SmtpSettings};
use crate::utils::AppState;

pub const USERNAME: &str = "admin";
pub const PASSWORD: &str = "devup24-demo!";

/// How far back the checks go: the first day of the 90-day bars.
const DAYS: i64 = 90;
/// Rows per INSERT; SQLite takes 32,766 values in one statement.
const BATCH: usize = 2_000;

pub async fn start(db: &DatabaseConnection, config: &Config) -> Result<(), ApiError> {
    if std::env::var_os("DEVUP24_DEMO_SETUP").is_some() {
        say!("체험판: 처음 설정 전 상태로 시작합니다.");
        return Ok(());
    }
    let now = std::env::var("DEVUP24_DEMO_NOW")
        .ok()
        .and_then(|v| v.parse().ok())
        .and_then(DateTime::from_timestamp_millis)
        .unwrap_or_else(Utc::now);
    let state = AppState {
        db: db.clone(),
        config: config.clone(),
        engine: engine::idle(db.clone()),
        day_counts: Default::default(),
        address_lock: Default::default(),
        page_lock: Default::default(),
        unknown_names: Default::default(),
        api_keys: Default::default(),
    };
    fill(&state, now).await?;
    crate::services::summaries::fill(db).await?;
    say!("체험판: 예시 데이터를 넣었습니다. 로그인 {USERNAME} / {PASSWORD}");
    Ok(())
}

/// Moments of the example data, in Korean time.
#[derive(Clone, Copy)]
struct Clock {
    now: DateTime<Utc>,
}

impl Clock {
    fn seoul() -> FixedOffset {
        FixedOffset::east_opt(9 * 3600).expect("valid offset")
    }

    /// h:m in Korea, that many days ago (negative: ahead).
    fn at(self, days_ago: i64, h: u32, m: u32) -> DateTime<Utc> {
        let day = self.now.with_timezone(&Self::seoul()).date_naive() - Duration::days(days_ago);
        let time = NaiveTime::from_hms_opt(h, m, 0).expect("a time of day");
        Self::seoul()
            .from_local_datetime(&day.and_time(time))
            .single()
            .expect("Korea has no clock changes")
            .with_timezone(&Utc)
    }
}

/// The same numbers every time on the same day (mulberry32).
struct Random(u32);

impl Random {
    fn of(monitor_id: i32, now: DateTime<Utc>) -> Self {
        let day = now.timestamp_millis() / 86_400_000;
        Self((i64::from(monitor_id) * 7919 + day) as u32)
    }

    /// 0 up to, not including, 1.
    fn next(&mut self) -> f64 {
        self.0 = self.0.wrapping_add(0x6d2b_79f5);
        let mut t = self.0;
        t = (t ^ (t >> 15)).wrapping_mul(t | 1);
        t ^= t.wrapping_add((t ^ (t >> 7)).wrapping_mul(t | 61));
        f64::from(t ^ (t >> 14)) / 4_294_967_296.0
    }

    /// A whole number from 0 up to, not including, n.
    fn below(&mut self, n: i64) -> i64 {
        (self.next() * n as f64).floor() as i64
    }
}

/// How a monitor's checks look while it is well.
struct Healthy {
    message: &'static str,
    code: Option<i32>,
    /// Slowest, fastest and usual answer (ms).
    fastest: f64,
    slowest: f64,
    usual: f64,
}

struct Example {
    key: &'static str,
    input: MonitorInput,
    /// None: a batch job, which has signals instead of checks.
    healthy: Option<Healthy>,
    /// Days until the certificate runs out.
    cert_days: Option<i64>,
}

/// An example once it is saved.
struct Watched {
    id: i32,
    example: Example,
}

impl Watched {
    fn every(&self) -> Duration {
        Duration::seconds(i64::from(self.example.input.interval_seconds))
    }
}

struct Channels {
    slack: i32,
    jandi: i32,
    mail: i32,
    webhook: i32,
}

fn examples(customer_id: i32, c: &Channels) -> Vec<Example> {
    let monitor = |kind: MonitorKind, name: &str, target: &str, tags: &[&str]| MonitorInput {
        customer_id,
        name: name.to_string(),
        kind,
        target: Some(target.to_string()).filter(|t| !t.is_empty()),
        port: None,
        interval_seconds: 60,
        timeout_seconds: 10,
        failure_threshold: 2,
        recovery_threshold: 2,
        renotify_minutes: None,
        http_method: None,
        accepted_status_codes: None,
        max_redirects: None,
        request_headers: None,
        saved_id: None,
        request_body: None,
        ignore_tls_errors: false,
        cert_expiry_alert_days: None,
        keyword: None,
        keyword_rule: None,
        keyword_case_sensitive: false,
        json_path: None,
        json_expected: None,
        json_operator: None,
        dns_record_type: None,
        dns_resolver: None,
        dns_expected: None,
        ping_count: None,
        description: None,
        tag_names: tags.iter().map(|t| (*t).to_string()).collect(),
        channel_ids: vec![c.slack, c.jandi],
    };
    let healthy = |message, code, [fastest, slowest, usual]: [f64; 3]| {
        Some(Healthy {
            message,
            code,
            fastest,
            slowest,
            usual,
        })
    };
    let web = |usual| healthy("응답 코드 200", Some(200), [120.0, 400.0, usual]);
    use MonitorKind::{Dns, Heartbeat, Http, Json as JsonApi, Ping, Port};
    vec![
        Example {
            key: "shop",
            input: MonitorInput {
                keyword: Some("장바구니".to_string()),
                keyword_rule: Some(KeywordRule::Present),
                ..monitor(
                    Http,
                    "쇼핑몰 웹사이트",
                    "https://shop.example.com/",
                    &["운영", "웹"],
                )
            },
            healthy: healthy(
                "‘장바구니’ 글자를 찾았습니다",
                Some(200),
                [120.0, 400.0, 205.0],
            ),
            cert_days: Some(64),
        },
        Example {
            key: "pay",
            input: MonitorInput {
                json_path: Some("status".to_string()),
                json_operator: Some(JsonOperator::Eq),
                json_expected: Some("ok".to_string()),
                failure_threshold: 1,
                channel_ids: vec![c.slack, c.jandi, c.mail, c.webhook],
                ..monitor(
                    JsonApi,
                    "결제 API",
                    "https://pay.example.com/health",
                    &["운영", "결제"],
                )
            },
            healthy: healthy("status = ok", Some(200), [120.0, 400.0, 170.0]),
            cert_days: Some(64),
        },
        Example {
            key: "login",
            input: monitor(
                Http,
                "회원 로그인",
                "https://shop.example.com/login",
                &["운영", "웹"],
            ),
            healthy: web(185.0),
            cert_days: Some(64),
        },
        Example {
            key: "booking",
            input: MonitorInput {
                interval_seconds: 300,
                ..monitor(Http, "예약 페이지", "https://booking.example.com/", &["웹"])
            },
            healthy: web(260.0),
            cert_days: Some(41),
        },
        Example {
            key: "help",
            input: MonitorInput {
                failure_threshold: 3,
                ..monitor(Http, "고객센터", "https://help.example.com/", &["웹"])
            },
            healthy: web(230.0),
            cert_days: Some(77),
        },
        Example {
            key: "orders",
            input: MonitorInput {
                port: Some(8443),
                ..monitor(Port, "주문 서버", "orders.example.com", &["운영"])
            },
            healthy: healthy("8443 포트 열림", None, [25.0, 110.0, 48.0]),
            cert_days: None,
        },
        Example {
            key: "nas",
            input: MonitorInput {
                ping_count: Some(3),
                interval_seconds: 120,
                ..monitor(Ping, "사내 NAS", "nas.example.com", &["사내"])
            },
            healthy: healthy("Ping 응답 3/3", None, [18.0, 70.0, 31.0]),
            cert_days: None,
        },
        Example {
            key: "dns",
            input: MonitorInput {
                dns_record_type: Some(DnsRecordType::A),
                interval_seconds: 300,
                ..monitor(Dns, "example.com DNS", "example.com", &["사내"])
            },
            healthy: healthy("93.184.215.14", None, [12.0, 80.0, 27.0]),
            cert_days: None,
        },
        Example {
            key: "staging",
            input: monitor(
                Http,
                "스테이징 서버",
                "https://staging.example.com/",
                &["개발"],
            ),
            healthy: web(290.0),
            cert_days: Some(58),
        },
        Example {
            key: "backup",
            input: MonitorInput {
                interval_seconds: 86_400,
                timeout_seconds: 3_600,
                ..monitor(Heartbeat, "야간 백업", "", &["사내"])
            },
            healthy: None,
            cert_days: None,
        },
    ]
}

struct Outage {
    key: &'static str,
    start: DateTime<Utc>,
    /// None: still going on.
    end: Option<DateTime<Utc>>,
    minutes: i64,
    cause: &'static str,
    code: Option<i32>,
    /// What came instead of the expected text ([받은 내용 보기], FR-010).
    received: Option<&'static str>,
}

fn outages(clock: Clock) -> Vec<Outage> {
    let past = |key, start: DateTime<Utc>, minutes, cause, code| Outage {
        key,
        start,
        end: Some(start + Duration::minutes(minutes)),
        minutes,
        cause,
        code,
        received: None,
    };
    vec![
        Outage {
            key: "pay",
            start: clock.now - Duration::minutes(134),
            end: None,
            minutes: 134,
            cause: "시간 초과 10초",
            code: None,
            received: None,
        },
        past("pay", clock.at(17, 10, 0), 95, "응답 코드 503", Some(503)),
        // Its page answered, but with something else on it.
        Outage {
            received: Some(
                "<!doctype html>\n<html lang=\"ko\">\n<title>쇼핑몰</title>\n<h1>잠시 뒤 다시 찾아 주세요</h1>\n<p>상품 정보를 불러오지 못했습니다.</p>",
            ),
            ..past(
                "shop",
                clock.at(19, 14, 10),
                10,
                "‘장바구니’ 글자를 찾지 못했습니다",
                Some(200),
            )
        },
        past("booking", clock.at(23, 9, 0), 40, "연결 거부", None),
        past("login", clock.at(41, 2, 15), 25, "응답 코드 502", Some(502)),
        past("orders", clock.at(63, 18, 30), 6, "연결 거부", None),
    ]
}

/// The monitor with a 점검 every week.
const SERVICED: &str = "orders";

/// One 점검 that is over.
struct PastTurn {
    start: DateTime<Utc>,
    planned_end: DateTime<Utc>,
    end: DateTime<Utc>,
}

/// The weekday of the 점검, 1 (월) to 7 (일): Sunday, but Wednesday when the 체험판 is made on a
/// Sunday, so that no turn is ever going on and every other number stays as it is.
fn serviced_on(clock: Clock) -> u8 {
    let today = clock.now.with_timezone(&Clock::seoul()).weekday();
    if today == chrono::Weekday::Sun { 3 } else { 7 }
}

/// The last two turns, 03:00 to 05:00; the older one was over early.
fn past_turns(clock: Clock) -> [PastTurn; 2] {
    let today = clock.now.with_timezone(&Clock::seoul()).weekday();
    let ago = (i64::from(today.number_from_monday()) - i64::from(serviced_on(clock))).rem_euclid(7);
    [(ago + 7, 4, 20), (ago, 5, 0)].map(|(days, h, m)| PastTurn {
        start: clock.at(days, 3, 0),
        planned_end: clock.at(days, 5, 0),
        end: clock.at(days, h, m),
    })
}

/// Where a monitor stands after its last check.
struct Last {
    at: DateTime<Utc>,
    latency_ms: Option<i32>,
    status: MonitorStatus,
    failures: i32,
    successes: i32,
}

/// Collects check rows and writes them a batch at a time.
struct Checks<'a, C: ConnectionTrait> {
    db: &'a C,
    rows: Vec<check_result::ActiveModel>,
}

impl<C: ConnectionTrait> Checks<'_, C> {
    async fn push(&mut self, row: check_result::ActiveModel) -> Result<(), ApiError> {
        self.rows.push(row);
        if self.rows.len() == BATCH {
            self.flush().await?;
        }
        Ok(())
    }

    async fn flush(&mut self) -> Result<(), ApiError> {
        if !self.rows.is_empty() {
            check_result::Entity::insert_many(std::mem::take(&mut self.rows))
                .exec_without_returning(self.db)
                .await?;
        }
        Ok(())
    }
}

/// A check row; the caller sets what the kind adds.
fn check(
    m: &Watched,
    at: DateTime<Utc>,
    status: &MonitorStatus,
    text: &str,
) -> check_result::ActiveModel {
    check_result::ActiveModel {
        monitor_id: Set(m.id),
        checked_at: Set(at.fixed_offset()),
        ok: Set(*status == MonitorStatus::Up),
        latency_ms: Set(None),
        status_code: Set(None),
        message: Set(Some(text.to_string())),
        in_maintenance: Set(false),
        status: Set(Some(status.to_value())),
        summary: Set(Some(text.to_string())),
        note: Set(None),
        duration_seconds: Set(None),
        ..Default::default()
    }
}

/// One check per interval from the first day to now (or to when it was paused).
async fn write_checks<C: ConnectionTrait>(
    checks: &mut Checks<'_, C>,
    clock: Clock,
    m: &Watched,
    healthy: &Healthy,
    end: DateTime<Utc>,
    outages: &[Outage],
) -> Result<Last, ApiError> {
    let mut rnd = Random::of(m.id, clock.now);
    let step = m.every();
    let span = healthy.slowest - healthy.fastest;
    // Lined up on the interval, the last one just before the end.
    let last_at = end
        - Duration::milliseconds(rnd.below(step.num_milliseconds().min(50_000)))
        - Duration::seconds(5);
    let first = clock.at(DAYS - 1, 0, 0);
    let count = (last_at - first).num_milliseconds() / step.num_milliseconds();
    let mut last = Last {
        at: last_at,
        latency_ms: None,
        status: MonitorStatus::Pending,
        failures: 0,
        successes: 0,
    };
    let mut drift = 0.0;
    let turns = past_turns(clock);
    for left in (0..=i32::try_from(count).unwrap_or(0)).rev() {
        let at = last_at - step * left;
        let outage = outages
            .iter()
            .find(|o| o.key == m.example.key && at >= o.start && o.end.is_none_or(|e| at < e));
        // 고객센터 missed only its last check: 확인 중 until it answers or fails twice more.
        let missed = m.example.key == "help" && left == 0;
        let row = if outage.is_some() || missed {
            last.failures += 1;
            last.successes = 0;
            last.latency_ms = None;
            last.status = if last.failures >= m.example.input.failure_threshold {
                MonitorStatus::Down
            } else {
                MonitorStatus::Pending
            };
            let cause = outage.map_or("시간 초과 10초", |o| o.cause);
            check_result::ActiveModel {
                status_code: Set(outage.and_then(|o| o.code)),
                received: Set(outage.and_then(|o| o.received).map(str::to_string)),
                ..check(m, at, &last.status, cause)
            }
        } else {
            last.failures = 0;
            last.successes += 1;
            last.status = MonitorStatus::Up;
            // Busier in the day (10~22시), a slow drift and the odd slow answer.
            let hour = f64::from(at.with_timezone(&Clock::seoul()).hour());
            let day = ((hour - 10.0) / 24.0 * std::f64::consts::TAU).sin();
            drift = drift * 0.92 + (rnd.next() - 0.5) * span * 0.08;
            let spike = if rnd.next() < 0.01 {
                rnd.next() * span * 0.5
            } else {
                0.0
            };
            let noise = (rnd.next() - 0.5) * span * 0.1;
            let ms = (healthy.usual + day * span * 0.12 + drift + spike + noise)
                .clamp(healthy.fastest, healthy.slowest)
                .round() as i32;
            last.latency_ms = Some(ms);
            // 점검 중: checked as ever, but not for or against 가용률.
            let serviced =
                m.example.key == SERVICED && turns.iter().any(|t| at >= t.start && at < t.end);
            let status = if serviced {
                MonitorStatus::Maintenance
            } else {
                MonitorStatus::Up
            };
            check_result::ActiveModel {
                ok: Set(true),
                latency_ms: Set(Some(ms)),
                status_code: Set(healthy.code),
                in_maintenance: Set(serviced),
                ..check(m, at, &status, healthy.message)
            }
        };
        checks.push(row).await?;
    }
    Ok(last)
}

/// 야간 백업: one signal a night when the job ends (03:00 + 25~38분), with the note it sends.
async fn write_signals<C: ConnectionTrait>(
    checks: &mut Checks<'_, C>,
    clock: Clock,
    m: &Watched,
) -> Result<Last, ApiError> {
    let mut rnd = Random::of(m.id, clock.now);
    let mut last = Last {
        at: clock.now,
        latency_ms: None,
        status: MonitorStatus::Up,
        failures: 0,
        successes: 0,
    };
    for days_ago in (0..DAYS).rev() {
        let ran = 1500 + rnd.below(780);
        let at = clock.at(days_ago, 3, 0) + Duration::seconds(rnd.below(120) + ran);
        let gb = 41.0 + (DAYS - 1 - days_ago) as f64 * 0.04 + rnd.next() * 0.6;
        // Tonight's has not run yet.
        if at > clock.now {
            continue;
        }
        last.at = at;
        last.successes += 1;
        checks
            .push(check_result::ActiveModel {
                duration_seconds: Set(i32::try_from(ran).ok()),
                note: Set(Some(format!("백업 {gb:.1}GB 완료"))),
                ..check(m, at, &MonitorStatus::Up, "신호를 받았습니다")
            })
            .await?;
    }
    Ok(last)
}

fn event(
    m: &Watched,
    kind: MonitorEventKind,
    message: String,
    at: DateTime<Utc>,
) -> monitor_event::ActiveModel {
    monitor_event::ActiveModel {
        customer_id: Set(m.example.input.customer_id),
        monitor_id: Set(m.id),
        kind: Set(kind),
        message: Set(Some(message)),
        occurred_at: Set(at.fixed_offset()),
        ..Default::default()
    }
}

/// An alert that got through at the first try.
fn sent(
    channel_id: i32,
    event: NotificationEvent,
    raised: DateTime<Utc>,
    at: DateTime<Utc>,
) -> notification_log::ActiveModel {
    notification_log::ActiveModel {
        channel_id: Set(Some(channel_id)),
        event: Set(event),
        success: Set(true),
        sent_at: Set(at.fixed_offset()),
        alert_at: Set(Some(raised.fixed_offset())),
        attempt: Set(Some(1)),
        ..Default::default()
    }
}

/// The outage, its events and the alerts sent for it. Returns the incident's id.
async fn write_outage<C: ConnectionTrait>(
    db: &C,
    m: &Watched,
    o: &Outage,
) -> Result<i32, ApiError> {
    // The outage counts from its first failed check; the alert goes out once it is confirmed.
    let confirmed = o.start + m.every() * (m.example.input.failure_threshold - 1);
    let note = (o.key == "pay" && o.end.is_some()).then(|| {
        "데이터베이스 연결 수 한도를 늘려 같은 장애가 다시 생기지 않게 했습니다.".to_string()
    });
    let incident_id = incident::ActiveModel {
        monitor_id: Set(m.id),
        started_at: Set(o.start.fixed_offset()),
        resolved_at: Set(o.end.map(|e| e.fixed_offset())),
        cause: Set(Some(o.cause.to_string())),
        note: Set(note),
        last_notified_at: Set(Some((confirmed + Duration::seconds(2)).fixed_offset())),
        created_at: Set(o.start.fixed_offset()),
        ..Default::default()
    }
    .insert(db)
    .await?
    .id;
    let mut moments = vec![(
        MonitorEventKind::Down,
        NotificationEvent::Down,
        o.cause.to_string(),
        confirmed,
    )];
    if let Some(end) = o.end {
        moments.push((
            MonitorEventKind::Up,
            NotificationEvent::Up,
            engine::lasted(Duration::minutes(o.minutes)),
            end,
        ));
    }
    for (kind, alert, message, at) in moments {
        event(m, kind, message, at).insert(db).await?;
        for c in &m.example.input.channel_ids {
            let arrived = at + Duration::milliseconds(1500 + i64::from(*c) * 300);
            notification_log::ActiveModel {
                monitor_id: Set(Some(m.id)),
                incident_id: Set(Some(incident_id)),
                ..sent(*c, alert.clone(), at, arrived)
            }
            .insert(db)
            .await?;
        }
    }
    Ok(incident_id)
}

/// A notice of the status page and its 기록, written through the routes, then dated: the first
/// at 'start', the rest 'step' apart.
async fn write_notice(
    state: &AppState,
    page_id: i32,
    input: NoticeInput,
    records: &[(NoticeState, &str)],
    start: DateTime<Utc>,
    step: Duration,
) -> Result<(), ApiError> {
    let Json(notice) =
        status_pages::create_notice(State(state.clone()), Path(page_id), Validated(Json(input)))
            .await?;
    for (stage, body) in records {
        let record = NoticeUpdateInput {
            state: stage.clone(),
            body: (*body).to_string(),
        };
        let _ = notices::add_update(
            State(state.clone()),
            Path(notice.id),
            Validated(Json(record)),
        )
        .await?;
    }
    let updates = status_notice_update::Entity::find()
        .filter(status_notice_update::Column::StatusNoticeId.eq(notice.id))
        .order_by_asc(status_notice_update::Column::Id)
        .all(&state.db)
        .await?;
    let mut at = start;
    for (i, u) in updates.into_iter().enumerate() {
        at = start + step * i32::try_from(i).unwrap_or(0);
        let mut am = u.into_active_model();
        am.created_at = Set(at.fixed_offset());
        am.update(&state.db).await?;
    }
    let n = status_notice::Entity::find_by_id(notice.id)
        .one(&state.db)
        .await?
        .ok_or_else(|| ApiError::not_found("공지"))?;
    let resolved = n.state == NoticeState::Resolved;
    let mut am = n.into_active_model();
    am.created_at = Set(start.fixed_offset());
    am.resolved_at = Set(resolved.then(|| at.fixed_offset()));
    am.update(&state.db).await?;
    Ok(())
}

/// 점검 일정: one to come every week, told on the status page, and its last two turns.
async fn write_maintenance(
    state: &AppState,
    clock: Clock,
    customer_id: i32,
    monitor_id: i32,
    page_id: i32,
) -> Result<(), ApiError> {
    let input = MaintenanceInput {
        customer_id,
        title: "주문 시스템 정기 점검".to_string(),
        description: Some("점검하는 동안 주문 처리가 잠시 늦어질 수 있습니다.".to_string()),
        timezone: "Asia/Seoul".to_string(),
        starts: None,
        ends: None,
        repeat: Some(Repeat {
            days: vec![serviced_on(clock)],
            at: "03:00".to_string(),
            length_minutes: 120,
            until: None,
            skipped: vec![],
        }),
        by_tag: false,
        monitor_ids: vec![monitor_id],
        tag_names: vec![],
        page_ids: vec![page_id],
        notice_days: 7,
    };
    let Json(made) = maintenances::create(State(state.clone()), Validated(Json(input))).await?;
    let m = maintenance::Entity::find_by_id(made.id)
        .one(&state.db)
        .await?
        .ok_or_else(|| ApiError::not_found("점검 일정"))?;
    let (title, description) = (m.title.clone(), m.description.clone());
    // As old as its turns.
    let added = clock.at(20, 11, 0);
    let mut am = m.into_active_model();
    am.repeat_from = Set(Some(added.with_timezone(&Clock::seoul()).date_naive()));
    am.created_at = Set(added.fixed_offset());
    am.update(&state.db).await?;
    for turn in past_turns(clock) {
        let row = maintenance_turn::ActiveModel {
            maintenance_id: Set(made.id),
            day: Set(turn.start.with_timezone(&Clock::seoul()).date_naive()),
            title: Set(title.clone()),
            description: Set(description.clone()),
            starts_at: Set(turn.start.fixed_offset()),
            planned_end: Set(turn.planned_end.fixed_offset()),
            ends_at: Set(turn.planned_end.fixed_offset()),
            ended_at: Set(Some(turn.end.fixed_offset())),
            ..Default::default()
        }
        .insert(&state.db)
        .await?;
        maintenance_turn_monitor::ActiveModel {
            maintenance_turn_id: Set(row.id),
            monitor_id: Set(monitor_id),
        }
        .insert(&state.db)
        .await?;
    }
    Ok(())
}

/// API 키: two in use and one turned off. None expires within a week, which would put a band over the
/// dashboard, and nobody knows the keys themselves.
async fn write_keys(state: &AppState, clock: Clock, customer_id: i32) -> Result<(), ApiError> {
    let last = |days: i64| {
        let day = (clock.now + Duration::days(days)).with_timezone(&Clock::seoul());
        api_keys::last_second(day.date_naive(), chrono_tz::Asia::Seoul).map(|t| t.fixed_offset())
    };
    let used = |minutes: i64| Some((clock.now - Duration::minutes(minutes)).fixed_offset());
    let off = clock.at(31, 10, 5).fixed_offset();
    for (name, role, added, expires_at, last_used_at, turned_off_at) in [
        (
            "옛 스크립트",
            ApiKeyRole::Edit,
            95,
            None,
            Some(off),
            Some(off),
        ),
        (
            "고객 대시보드 연동",
            ApiKeyRole::Read,
            60,
            last(305),
            used(4),
            None,
        ),
        (
            "배포 자동화",
            ApiKeyRole::Edit,
            46,
            last(319),
            used(95),
            None,
        ),
    ] {
        let key = api_keys::random_key();
        api_key::ActiveModel {
            customer_id: Set(customer_id),
            name: Set(name.to_string()),
            starts_with: Set(api_keys::starts_with(&key)),
            key_hash: Set(sha256_hex(&key)),
            role: Set(role),
            expires_at: Set(expires_at),
            last_used_at: Set(last_used_at),
            turned_off_at: Set(turned_off_at),
            created_at: Set(clock.at(added, 14, 0).fixed_offset()),
            ..Default::default()
        }
        .insert(&state.db)
        .await?;
    }
    Ok(())
}

/// Everything the 체험판 shows, standing at 'now'.
pub async fn fill(state: &AppState, now: DateTime<Utc>) -> Result<(), ApiError> {
    let db = &state.db;
    let clock = Clock { now };

    admin_user::ActiveModel {
        username: Set(USERNAME.to_string()),
        password_hash: Set(auth::hash_password(PASSWORD)?),
        created_at: Set(now.fixed_offset()),
        ..Default::default()
    }
    .insert(db)
    .await?;
    let customer_id = customer::ActiveModel {
        name: Set(DEFAULT_CUSTOMER_NAME.to_string()),
        is_default: Set(true),
        created_at: Set(now.fixed_offset()),
        ..Default::default()
    }
    .insert(db)
    .await?
    .id;
    settings::put(db, GENERAL_KEY, &General::default()).await?;
    let smtp = SmtpSettings {
        host: "smtp.example.com".to_string(),
        port: 587,
        security: SmtpSecurity::Starttls,
        username: Some("alerts".to_string()),
        password: Some("demo-only".to_string()),
        from: "Devup24 <alerts@example.com>".to_string(),
        password_lost: false,
    };
    settings::put_smtp(db, &smtp).await?;

    let channel = async |name: &str, kind, webhook: Option<&str>, email_to: &[&str]| {
        let token = || {
            [(
                "Authorization".to_string(),
                "Bearer devup24demo".to_string(),
            )]
        };
        let input = ChannelInput {
            customer_id,
            name: name.to_string(),
            is_default: kind == ChannelKind::Slack,
            request_headers: (kind == ChannelKind::Webhook).then(|| token().into()),
            naver_works: None,
            kind,
            webhook_url: webhook.map(str::to_string),
            email_to: email_to.iter().map(|e| (*e).to_string()).collect(),
        };
        let Json(c) = channels::create(State(state.clone()), Validated(Json(input))).await?;
        Ok::<i32, ApiError>(c.id)
    };
    let ids = Channels {
        slack: channel(
            "Slack #장애알림",
            ChannelKind::Slack,
            Some("https://hooks.slack.com/services/T0DEMO/B0DEMO/devup24demo"),
            &[],
        )
        .await?,
        jandi: channel(
            "잔디 운영팀",
            ChannelKind::Jandi,
            Some("https://wh.jandi.com/connect-api/webhook/0/devup24demo"),
            &[],
        )
        .await?,
        mail: channel(
            "운영팀 메일",
            ChannelKind::Email,
            None,
            &["ops@example.com", "cto@example.com"],
        )
        .await?,
        webhook: channel(
            "사내 알림 서버",
            ChannelKind::Webhook,
            Some("https://alerts.example.com/devup24"),
            &[],
        )
        .await?,
    };

    let mut watched = Vec::new();
    for example in examples(customer_id, &ids) {
        let input = example.input.clone();
        let Json(m) = monitors::create(State(state.clone()), Validated(Json(input))).await?;
        watched.push(Watched { id: m.id, example });
    }
    let by_key: HashMap<&str, &Watched> = watched.iter().map(|m| (m.example.key, m)).collect();

    // The past, in one transaction.
    let outages = outages(clock);
    let paused_at = clock.at(3, 18, 20);
    let txn = db.begin().await?;
    let mut checks = Checks {
        db: &txn,
        rows: Vec::with_capacity(BATCH),
    };
    for m in &watched {
        let paused = m.example.key == "staging";
        let last = match &m.example.healthy {
            Some(healthy) => {
                let end = if paused { paused_at } else { now };
                write_checks(&mut checks, clock, m, healthy, end, &outages).await?
            }
            None => write_signals(&mut checks, clock, m).await?,
        };
        let row = monitor::Entity::find_by_id(m.id)
            .one(&txn)
            .await?
            .ok_or_else(|| ApiError::not_found("감시 대상"))?;
        let mut am = row.into_active_model();
        am.status = Set(if paused {
            MonitorStatus::Paused
        } else {
            last.status
        });
        am.consecutive_failures = Set(last.failures);
        am.consecutive_successes = Set(last.successes);
        am.last_checked_at = Set(Some(last.at.fixed_offset()));
        am.last_latency_ms = Set(last.latency_ms);
        am.cert_expires_at = Set(m
            .example
            .cert_days
            .map(|days| clock.at(-days, 9, 0).fixed_offset()));
        am.cert_issuer = Set(m.example.cert_days.map(|_| "Let's Encrypt R11".to_string()));
        am.created_at =
            Set((clock.at(100, 11, 0) + Duration::minutes(i64::from(m.id) * 4)).fixed_offset());
        am.update(&txn).await?;
    }
    checks.flush().await?;

    let mut open_incident = None;
    for o in &outages {
        let id = write_outage(&txn, by_key[o.key], o).await?;
        if o.end.is_none() {
            open_incident = Some(id);
        }
    }
    event(
        by_key["staging"],
        MonitorEventKind::Paused,
        format!("바꾼 사람: {USERNAME}"),
        paused_at,
    )
    .insert(&txn)
    .await?;
    // Each channel was tried once when it was added.
    let added = clock.at(98, 14, 20);
    for id in [ids.slack, ids.jandi, ids.mail, ids.webhook] {
        let tried = added + Duration::seconds(i64::from(id) * 90);
        sent(id, NotificationEvent::Test, tried, tried)
            .insert(&txn)
            .await?;
        let row = notification_channel::Entity::find_by_id(id)
            .one(&txn)
            .await?
            .ok_or_else(|| ApiError::not_found("알림 채널"))?;
        let mut am = row.into_active_model();
        am.created_at = Set((added + Duration::minutes(i64::from(id))).fixed_offset());
        am.update(&txn).await?;
    }
    txn.commit().await?;

    let shown = |key: &str, name: &str, group: &str| PageMonitor {
        monitor_id: by_key[key].id,
        display_name: Some(name.to_string()),
        group_name: Some(group.to_string()),
    };
    let page = StatusPageInput {
        customer_id,
        slug: "devfive".to_string(),
        title: "데브파이브 서비스 상태".to_string(),
        description: Some(
            "데브파이브가 운영하는 서비스의 지금 상태와 지난 장애를 알려 드립니다.".to_string(),
        ),
        logo_url: None,
        logo_alt: None,
        language: Some("ko".to_string()),
        timezone: Some("Asia/Seoul".to_string()),
        footer: Some("문의: support@example.com".to_string()),
        is_published: None,
        monitors: vec![
            shown("shop", "쇼핑몰", "고객 서비스"),
            shown("pay", "결제", "고객 서비스"),
            shown("login", "로그인", "고객 서비스"),
            shown("booking", "예약", "고객 서비스"),
            shown("help", "고객센터", "고객 서비스"),
            shown("orders", "주문 처리", "내부 시스템"),
        ],
    };
    // One still being made ready: 게시 안 함 in the list (FR-030).
    let soon = StatusPageInput {
        slug: "new-service".to_string(),
        title: "새 서비스 상태".to_string(),
        monitors: vec![shown("staging", "새 서비스", "")],
        is_published: Some(false),
        customer_id,
        description: None,
        logo_url: None,
        logo_alt: None,
        language: Some("ko".to_string()),
        timezone: None,
        footer: None,
    };
    let Json(page) = status_pages::create(State(state.clone()), Validated(Json(page))).await?;
    let _ = status_pages::create(State(state.clone()), Validated(Json(soon))).await?;
    write_maintenance(state, clock, customer_id, by_key[SERVICED].id, page.id).await?;
    write_keys(state, clock, customer_id).await?;

    // The notice for the outage going on, then two finished ones on their outage days.
    let notice = |title: &str, body: &str, key: &str, incident_id| NoticeInput {
        title: title.to_string(),
        state: NoticeState::Investigating,
        body: body.to_string(),
        incident_id,
        affected: vec![by_key[key].id],
    };
    write_notice(
        state,
        page.id,
        notice(
            "결제 지연",
            "일부 결제가 늦게 처리되고 있습니다. 원인을 확인하고 있습니다.",
            "pay",
            open_incident,
        ),
        &[(
            NoticeState::Identified,
            "결제 대행사 연동 서버의 응답이 늦어진 것을 확인했습니다. 복구 작업 중입니다.",
        )],
        now - Duration::minutes(134 - 9),
        Duration::minutes(52),
    )
    .await?;
    write_notice(
        state,
        page.id,
        notice(
            "결제 오류",
            "결제가 실패하고 있습니다. 확인하고 있습니다.",
            "pay",
            None,
        ),
        &[
            (
                NoticeState::Identified,
                "데이터베이스 연결이 끊긴 것을 찾았습니다.",
            ),
            (
                NoticeState::Resolved,
                "연결을 복구했고 결제가 정상으로 돌아왔습니다.",
            ),
        ],
        clock.at(17, 10, 5),
        Duration::minutes(40),
    )
    .await?;
    write_notice(
        state,
        page.id,
        notice(
            "예약 페이지 접속 지연",
            "예약 페이지가 열리지 않습니다.",
            "booking",
            None,
        ),
        &[(
            NoticeState::Resolved,
            "서버를 다시 시작해 정상으로 돌아왔습니다.",
        )],
        clock.at(23, 9, 6),
        Duration::minutes(30),
    )
    .await
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::config::{IN_MEMORY, create_db_connection};
    use crate::models::system_event;
    use crate::routes::api::system::Capabilities;
    use crate::services;
    use sea_orm::PaginatorTrait;

    async fn state() -> AppState {
        let db = create_db_connection(IN_MEMORY).await;
        vespertide::vespertide_migration!(&db)
            .await
            .expect("migrate");
        let config = Config::from_env(None);
        assert_eq!(config.database_url, IN_MEMORY);
        AppState {
            engine: engine::idle(db.clone()),
            db,
            config,
            day_counts: Default::default(),
            address_lock: Default::default(),
            page_lock: Default::default(),
            unknown_names: Default::default(),
            api_keys: Default::default(),
        }
    }

    async fn status_of(state: &AppState, id: i32) -> MonitorStatus {
        monitor::Entity::find_by_id(id)
            .one(&state.db)
            .await
            .expect("query")
            .expect("monitor")
            .status
    }

    #[tokio::test]
    async fn the_numbers_follow_from_the_same_rows() {
        let state = state().await;
        let now = Utc::now();
        fill(&state, now).await.expect("fill");
        let all = monitor::Entity::find()
            .order_by_asc(monitor::Column::Id)
            .all(&state.db)
            .await
            .expect("monitors");
        let count = |s: MonitorStatus| all.iter().filter(|m| m.status == s).count();
        // Every state is there to look at.
        assert_eq!(all.len(), 10);
        assert_eq!(count(MonitorStatus::Up), 7);
        assert_eq!(count(MonitorStatus::Down), 1);
        assert_eq!(count(MonitorStatus::Pending), 1);
        assert_eq!(count(MonitorStatus::Paused), 1);
        for m in &all {
            // No address of a real or local machine.
            let target = m.target.as_deref().unwrap_or("example.com");
            assert!(target.contains("example.com"), "{target}");
        }

        // 결제 API: 134 minutes of 24 hours down, and 95 more in the 30 days before.
        let pay = all.iter().find(|m| m.name == "결제 API").expect("pay");
        let day = services::uptime(&state.db, pay.id, now - Duration::hours(24))
            .await
            .expect("uptime")
            .expect("checks");
        assert!((90.0..91.5).contains(&day), "{day}");
        let month = services::uptime(&state.db, pay.id, now - Duration::days(30))
            .await
            .expect("uptime")
            .expect("checks");
        assert!((99.3..99.6).contains(&month), "{month}");
        let open = incident::Entity::find()
            .filter(incident::Column::ResolvedAt.is_null())
            .all(&state.db)
            .await
            .expect("incidents");
        assert_eq!(open.len(), 1);
        assert_eq!(open[0].monitor_id, pay.id);

        // [받은 내용 보기] has something to show, and only where a text was missing.
        let received = check_result::Entity::find()
            .filter(check_result::Column::Received.is_not_null())
            .all(&state.db)
            .await
            .expect("checks");
        assert_eq!(received.len(), 10);
        for c in &received {
            assert!(!c.ok);
            assert!(!c.received.as_deref().unwrap().contains("장바구니"));
            let said = c.summary.as_deref().unwrap();
            assert_eq!(said, "‘장바구니’ 글자를 찾지 못했습니다");
        }

        // The summaries say the same as the checks they are made of.
        services::summaries::fill(&state.db)
            .await
            .expect("summaries");
        for m in &all {
            let checks = check_result::Entity::find()
                .filter(check_result::Column::MonitorId.eq(m.id))
                .count(&state.db)
                .await
                .expect("checks");
            let counts = services::summaries::since(&state.db, m.id, now - Duration::days(120))
                .await
                .expect("summaries");
            assert_eq!(
                counts.ok + counts.failed + counts.maintenance,
                i64::try_from(checks).unwrap()
            );
            // Two hours, and one hour and twenty minutes of the week before.
            let serviced = m.name == "주문 서버";
            assert_eq!(counts.maintenance > 0, serviced, "{}", m.name);
        }

        // One check per interval: no gap longer than that in a day of 결제 API.
        let times: Vec<_> = check_result::Entity::find()
            .filter(check_result::Column::MonitorId.eq(pay.id))
            .filter(check_result::Column::CheckedAt.gte((now - Duration::hours(24)).fixed_offset()))
            .order_by_asc(check_result::Column::CheckedAt)
            .all(&state.db)
            .await
            .expect("checks")
            .into_iter()
            .map(|c| c.checked_at)
            .collect();
        assert!(times.len() >= 1439);
        assert!(
            times
                .windows(2)
                .all(|w| w[1] - w[0] == Duration::minutes(1))
        );

        // Every alert got through, so no warning sits above the dashboard.
        let failed = notification_log::Entity::find()
            .filter(notification_log::Column::Success.eq(false))
            .count(&state.db)
            .await
            .expect("logs");
        assert_eq!(failed, 0);
        let keys = api_key::Entity::find()
            .order_by_asc(api_key::Column::Id)
            .all(&state.db)
            .await
            .expect("keys");
        use api_keys::KeyState::{Off, On};
        assert_eq!(
            keys.iter()
                .map(|k| api_keys::state(k, now + Duration::days(api_keys::WARNED_DAYS + 1)))
                .collect::<Vec<_>>(),
            [Off, On, On]
        );
        let system = system_event::Entity::find().count(&state.db).await;
        assert_eq!(system.expect("events"), 0);
        // The account the 체험판 is signed in with.
        let admin = admin_user::Entity::find()
            .one(&state.db)
            .await
            .expect("query")
            .expect("admin");
        assert_eq!(admin.username, USERNAME);
        assert!(auth::verify_password(PASSWORD, &admin.password_hash));
    }

    /// One to come, two over and none going on, whatever day and hour the 체험판 is made at.
    #[rstest::rstest]
    #[case::sunday_in_its_hours("2026-12-20T04:00:00+09:00", 3)]
    #[case::sunday_night("2026-12-20T23:59:00+09:00", 3)]
    #[case::monday("2026-12-21T00:00:00+09:00", 7)]
    #[case::wednesday_in_its_hours("2026-12-23T04:00:00+09:00", 7)]
    #[case::saturday_night("2026-12-26T23:59:00+09:00", 7)]
    fn no_turn_is_going_on(#[case] now: &str, #[case] day: u8) {
        let clock = Clock {
            now: DateTime::parse_from_rfc3339(now).unwrap().to_utc(),
        };
        assert_eq!(serviced_on(clock), day);
        let turns = past_turns(clock);
        for turn in &turns {
            let local = turn.start.with_timezone(&Clock::seoul());
            assert_eq!(local.weekday().number_from_monday(), u32::from(day));
            assert_eq!(local.hour(), 3);
            assert!(turn.end <= turn.planned_end && turn.planned_end < clock.now);
        }
        assert_eq!(turns[1].start - turns[0].start, Duration::days(7));
        assert!(clock.now - turns[1].start < Duration::days(7));
    }

    /// The addresses below do not exist: anything that left this process would fail.
    #[tokio::test]
    async fn nothing_is_watched_sent_or_fetched() {
        let mut state = state().await;
        state.engine = engine::start(state.db.clone());
        let customer_id = customer::ActiveModel {
            name: Set(DEFAULT_CUSTOMER_NAME.to_string()),
            is_default: Set(true),
            created_at: Set(Utc::now().fixed_offset()),
            ..Default::default()
        }
        .insert(&state.db)
        .await
        .expect("customer")
        .id;
        let mut made = Vec::new();
        for kind in [ChannelKind::Slack, ChannelKind::Webhook] {
            let input = ChannelInput {
                customer_id,
                name: "운영방".to_string(),
                kind,
                request_headers: None,
                naver_works: None,
                webhook_url: Some("https://slack.invalid/services/T0/B0/x".to_string()),
                email_to: vec![],
                is_default: true,
            };
            let Json(c) = channels::create(State(state.clone()), Validated(Json(input)))
                .await
                .expect("channel");
            let Json(tried) = channels::test(State(state.clone()), Path(c.id))
                .await
                .expect("test message");
            assert!(tried.ok, "{}", tried.message);
            made.push(c.id);
        }

        let ids = Channels {
            slack: made[0],
            jandi: made[0],
            mail: made[0],
            webhook: made[1],
        };
        for example in examples(customer_id, &ids) {
            let mut input = example.input;
            input.target = input
                .target
                .map(|t| t.replace("example.com", "test.invalid"));
            let heartbeat = input.kind == MonitorKind::Heartbeat;
            if !heartbeat {
                let Json(now) =
                    monitors::test(State(state.clone()), Validated(Json(input.clone())))
                        .await
                        .expect("지금 시험");
                assert!(now.ok, "{}: {:?}", input.name, now.summary);
            }
            // Saved, it gets its one check and leaves 확인 중.
            let Json(m) = monitors::create(State(state.clone()), Validated(Json(input)))
                .await
                .expect("create");
            let mut left = 100;
            while status_of(&state, m.id).await == MonitorStatus::Pending && left > 0 {
                tokio::time::sleep(std::time::Duration::from_millis(20)).await;
                left -= 1;
            }
            assert_eq!(status_of(&state, m.id).await, MonitorStatus::Up);
        }

        // The usual rules still judge the answer.
        let shop = examples(customer_id, &ids).remove(0).input;
        let wrong = MonitorInput {
            keyword: Some("없는 글자".to_string()),
            ..shop
        };
        let Json(now) = monitors::test(State(state.clone()), Validated(Json(wrong)))
            .await
            .expect("지금 시험");
        assert!(!now.ok);

        let http = reqwest::Client::new();
        let update = services::update::check(&state.db, &http).await;
        assert_eq!((update.latest, update.error), (None, None));
        let Json(Capabilities { ping }) = crate::routes::api::system::capabilities()
            .await
            .expect("capabilities");
        assert!(ping);
    }
}
