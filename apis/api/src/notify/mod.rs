//! Alert delivery to Slack, JANDI and e-mail, with a notification_log row per attempt.
//! A failed alert is sent again one and five minutes later (FR-025); the third failure is
//! what the dashboard reports as 알림 발송 실패 (SCR-03-8).

pub mod failure;

use chrono::{DateTime, FixedOffset, Utc};
use sea_orm::{ActiveModelTrait, ColumnTrait, DatabaseConnection, EntityTrait, QueryFilter, Set};
use serde_json::{Value, json};

use crate::models::notification_channel::{self, NotificationKind};
use crate::models::notification_log::{self, NotificationEvent};
use crate::models::{monitor, monitor_channel};
use crate::services::settings::{self, SMTP_KEY, SmtpSecurity, SmtpSettings};

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum AlertKind {
    Down,
    Up {
        down_for: chrono::Duration,
    },
    Renotify {
        down_for: chrono::Duration,
    },
    CertExpiring {
        days_left: i64,
    },
    Test,
    /// 감시 서버 인터넷 이상 (SCR-03-8): sent instead of one alert per failing target.
    ProbeOutage {
        since: DateTime<Utc>,
        failed: usize,
        total: usize,
    },
}

/// The third attempt (first send, again 1분 after it fails, again 5분 after that) is the last.
pub const FINAL_ATTEMPT: i16 = 3;

/// Seconds to wait after a failed send before the next: 1분 뒤, then 5분 뒤 (명세 11:14797).
/// DEVUP24_NOTIFY_RETRY_SECONDS="60,300" (two numbers) shortens them for local testing.
pub fn retry_offsets() -> [u64; 2] {
    std::env::var("DEVUP24_NOTIFY_RETRY_SECONDS")
        .ok()
        .and_then(|v| parse_offsets(&v))
        .unwrap_or([60, 300])
}

fn parse_offsets(v: &str) -> Option<[u64; 2]> {
    let parts: Vec<u64> = v
        .split(',')
        .map(|s| s.trim().parse().ok())
        .collect::<Option<Vec<u64>>>()?;
    match parts[..] {
        [a, b] => Some([a, b]),
        _ => None,
    }
}

#[derive(Debug, Clone)]
pub struct Alert {
    pub kind: AlertKind,
    pub monitor_id: Option<i32>,
    pub monitor_name: String,
    pub target: Option<String>,
    pub message: Option<String>,
    pub incident_id: Option<i32>,
    pub at: DateTime<Utc>,
}

impl Alert {
    pub fn for_monitor(
        kind: AlertKind,
        m: &monitor::Model,
        message: Option<String>,
        incident_id: Option<i32>,
    ) -> Self {
        Self {
            kind,
            monitor_id: Some(m.id),
            monitor_name: m.name.clone(),
            target: m.target.clone(),
            message,
            incident_id,
            at: Utc::now(),
        }
    }

    fn event(&self) -> NotificationEvent {
        match self.kind {
            AlertKind::Down => NotificationEvent::Down,
            AlertKind::Up { .. } => NotificationEvent::Up,
            AlertKind::Renotify { .. } => NotificationEvent::Renotify,
            AlertKind::CertExpiring { .. } => NotificationEvent::CertExpiring,
            AlertKind::Test => NotificationEvent::Test,
            // The log has no event of its own for it (an enum value would rebuild the table on
            // SQLite); system_kind tells the two apart.
            AlertKind::ProbeOutage { .. } => NotificationEvent::Down,
        }
    }

    /// notification_log.system_kind: set when the alert is about Devup24 itself.
    fn system_kind(&self) -> Option<String> {
        matches!(self.kind, AlertKind::ProbeOutage { .. }).then(|| "probe_outage".to_string())
    }

    /// 감시 서버 인터넷 이상: one warning, not tied to a monitor.
    pub fn probe_outage(since: DateTime<Utc>, failed: usize, total: usize) -> Self {
        Self {
            kind: AlertKind::ProbeOutage {
                since,
                failed,
                total,
            },
            monitor_id: None,
            monitor_name: "감시 서버".to_string(),
            target: None,
            message: None,
            incident_id: None,
            at: Utc::now(),
        }
    }
}

/// Text shown in every channel. Korean copy follows the wireframe tone.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Text {
    pub title: String,
    pub lines: Vec<String>,
    pub color: &'static str,
    /// [상세 보기]: only with an 외부 접속 주소 (FR-077).
    pub link: Option<String>,
}

/// The screen an alert is about, at the 외부 접속 주소.
fn detail_link(origin: &str, alert: &Alert) -> Option<String> {
    match (&alert.kind, alert.incident_id, alert.monitor_id) {
        (AlertKind::Test, ..) => None,
        (_, Some(id), _) => Some(format!("{origin}/incidents/{id}")),
        (_, None, Some(id)) => Some(format!("{origin}/monitors/{id}")),
        // About Devup24 itself: the dashboard shows the same warning.
        (_, None, None) => Some(format!("{origin}/")),
    }
}

fn kst_time(at: DateTime<Utc>) -> String {
    let offset = FixedOffset::east_opt(9 * 3600).expect("valid offset");
    at.with_timezone(&offset).format("%H:%M").to_string()
}

fn kst(at: DateTime<Utc>) -> String {
    let offset = FixedOffset::east_opt(9 * 3600).expect("valid offset");
    at.with_timezone(&offset)
        .format("%Y-%m-%d %H:%M:%S (KST)")
        .to_string()
}

/// "error sending request: tcp connect error: Connection refused (os error 61)": reqwest's
/// own text leaves out the cause that says what went wrong (06-2, 07-5 read it).
pub fn error_chain(e: &(dyn std::error::Error + 'static)) -> String {
    let mut parts = vec![e.to_string()];
    let mut cur = e.source();
    while let Some(c) = cur {
        let text = c.to_string();
        if parts.last() != Some(&text) {
            parts.push(text);
        }
        cur = c.source();
    }
    parts.join(": ")
}

pub fn human_duration(d: chrono::Duration) -> String {
    let mins = d.num_minutes().max(0);
    if mins < 1 {
        return format!("{}초", d.num_seconds().max(0));
    }
    let (h, m) = (mins / 60, mins % 60);
    match (h, m) {
        (0, m) => format!("{m}분"),
        (h, 0) => format!("{h}시간"),
        (h, m) => format!("{h}시간 {m}분"),
    }
}

pub fn render(alert: &Alert) -> Text {
    let name = &alert.monitor_name;
    let mut lines = Vec::new();
    if let Some(t) = &alert.target {
        lines.push(t.clone());
    }
    let (title, color) = match &alert.kind {
        AlertKind::Down => {
            if let Some(m) = &alert.message {
                lines.push(format!("원인: {m}"));
            }
            lines.push(format!("시작: {}", kst(alert.at)));
            (format!("[장애] {name}"), "#E5323F")
        }
        AlertKind::Up { down_for } => {
            lines.push(format!("장애 시간: {}", human_duration(*down_for)));
            lines.push(format!("회복: {}", kst(alert.at)));
            (format!("[회복] {name}"), "#179F5E")
        }
        AlertKind::Renotify { down_for } => {
            if let Some(m) = &alert.message {
                lines.push(format!("원인: {m}"));
            }
            (
                format!("[장애 계속] {name} · {}째", human_duration(*down_for)),
                "#E5323F",
            )
        }
        AlertKind::CertExpiring { days_left } => {
            let when = if *days_left < 0 {
                format!("인증서가 {}일 전에 만료되었습니다", -days_left)
            } else {
                format!("인증서 만료까지 {days_left}일 남았습니다")
            };
            lines.push(when);
            (format!("[인증서 만료 예정] {name}"), "#D07E00")
        }
        AlertKind::Test => {
            lines.push("알림 채널 설정이 맞는지 확인하는 시험 알림입니다.".to_string());
            ("[시험] Devup24 알림".to_string(), "#552AFF")
        }
        AlertKind::ProbeOutage {
            since,
            failed,
            total,
        } => {
            lines.push(format!(
                "{}부터 외부 대상 {total}개 중 {failed}개가 함께 실패했습니다.",
                kst_time(*since)
            ));
            lines.push("대상마다 장애 알림을 보내지 않고 이 경고만 보냈습니다.".to_string());
            (
                "[경고] 감시 서버의 인터넷 연결을 확인해 주세요".to_string(),
                "#E5323F",
            )
        }
    };
    Text {
        title,
        lines,
        color,
        link: None,
    }
}

pub fn slack_payload(t: &Text) -> Value {
    let link = t
        .link
        .as_ref()
        .map(|url| format!("\n<{url}|상세 보기>"))
        .unwrap_or_default();
    json!({ "text": format!("*{}*\n{}{link}", t.title, t.lines.join("\n")) })
}

/// The lines, and the address itself where a channel has no link text.
fn lines_with_address(t: &Text) -> Vec<String> {
    let mut lines = t.lines.clone();
    lines.extend(t.link.as_ref().map(|url| format!("상세 보기: {url}")));
    lines
}

pub fn jandi_payload(t: &Text) -> Value {
    json!({
        "body": t.title,
        "connectColor": t.color,
        "connectInfo": [{ "title": t.title, "description": lines_with_address(t).join("\n") }]
    })
}

fn webhook_url(config: &Value) -> Result<&str, String> {
    config
        .get("webhookUrl")
        .and_then(Value::as_str)
        .filter(|u| u.starts_with("https://"))
        .ok_or_else(|| "웹훅 주소가 없거나 https://로 시작하지 않습니다".to_string())
}

/// Cheap to clone: the HTTP client and the pool are shared.
#[derive(Clone)]
pub struct Notifier {
    http: reqwest::Client,
    db: DatabaseConnection,
}

pub fn email_body(t: &Text) -> String {
    let mut body = lines_with_address(t).join(
        "
",
    );
    body.push_str(
        "

-- 
Devup24 서비스 감시 알림",
    );
    body
}

fn recipients(config: &Value) -> Vec<String> {
    config
        .get("to")
        .and_then(Value::as_array)
        .map(|a| {
            a.iter()
                .filter_map(Value::as_str)
                .map(str::to_string)
                .collect()
        })
        .unwrap_or_default()
}

/// Sends one plain-text message with the stored SMTP settings.
pub async fn send_mail(
    smtp: &SmtpSettings,
    to: &[String],
    subject: &str,
    body: String,
) -> Result<(), String> {
    use lettre::message::Mailbox;
    use lettre::message::header::ContentType;
    use lettre::transport::smtp::authentication::Credentials;
    use lettre::{AsyncSmtpTransport, AsyncTransport, Message, Tokio1Executor};

    let from: Mailbox = smtp
        .from
        .parse()
        .map_err(|_| format!("보내는 주소가 틀렸습니다: {}", smtp.from))?;
    let mut builder = Message::builder()
        .from(from)
        .subject(subject)
        .header(ContentType::TEXT_PLAIN);
    for addr in to {
        let mb: Mailbox = addr
            .parse()
            .map_err(|_| format!("받는 주소가 틀렸습니다: {addr}"))?;
        builder = builder.to(mb);
    }
    let message = builder
        .body(body)
        .map_err(|e| format!("메일을 만들지 못했습니다: {e}"))?;
    let transport = match smtp.security {
        SmtpSecurity::Tls => AsyncSmtpTransport::<Tokio1Executor>::relay(&smtp.host),
        SmtpSecurity::Starttls => AsyncSmtpTransport::<Tokio1Executor>::starttls_relay(&smtp.host),
        SmtpSecurity::None => Ok(AsyncSmtpTransport::<Tokio1Executor>::builder_dangerous(
            smtp.host.clone(),
        )),
    }
    .map_err(|e| format!("메일 서버 설정이 틀렸습니다: {e}"))?
    .port(smtp.port)
    .timeout(Some(std::time::Duration::from_secs(20)));
    let transport = match (&smtp.username, &smtp.password) {
        (Some(u), Some(p)) if !u.is_empty() => {
            transport.credentials(Credentials::new(u.clone(), p.clone()))
        }
        _ => transport,
    }
    .build();
    if cfg!(feature = "demo") {
        return Ok(());
    }
    transport
        .send(message)
        .await
        .map(|_| ())
        .map_err(|e| format!("메일 발송 실패: {e}"))
}

impl Notifier {
    pub fn new(db: DatabaseConnection) -> Self {
        let http = reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(15))
            .user_agent(concat!("Devup24/", env!("CARGO_PKG_VERSION")))
            .build()
            .unwrap_or_else(|_| reqwest::Client::new());
        Self { http, db }
    }

    pub async fn send(
        &self,
        channel: &notification_channel::Model,
        alert: &Alert,
    ) -> Result<(), String> {
        let mut text = render(alert);
        // An alert without its link is better than none.
        text.link = settings::external_url(&self.db)
            .await
            .ok()
            .flatten()
            .and_then(|origin| detail_link(&origin, alert));
        match channel.kind {
            NotificationKind::Slack => {
                self.post(webhook_url(&channel.config)?, &slack_payload(&text), None)
                    .await
            }
            NotificationKind::Jandi => {
                self.post(
                    webhook_url(&channel.config)?,
                    &jandi_payload(&text),
                    Some("application/vnd.tosslab.jandi-v2+json"),
                )
                .await
            }
            NotificationKind::Email => {
                let smtp: SmtpSettings = settings::get(&self.db, SMTP_KEY)
                    .await
                    .map_err(|e| format!("메일 서버 설정을 읽지 못했습니다: {e}"))?
                    .ok_or_else(|| "메일 서버(SMTP)가 설정되지 않았습니다".to_string())?;
                let to = recipients(&channel.config);
                if to.is_empty() {
                    return Err("받는 메일 주소가 없습니다".to_string());
                }
                send_mail(&smtp, &to, &text.title, email_body(&text)).await
            }
        }
    }

    async fn post(&self, url: &str, body: &Value, accept: Option<&str>) -> Result<(), String> {
        if cfg!(feature = "demo") {
            return Ok(());
        }
        let mut req = self.http.post(url).json(body);
        if let Some(a) = accept {
            req = req.header(reqwest::header::ACCEPT, a);
        }
        let resp = req
            .send()
            .await
            .map_err(|e| format!("발송 실패: {}", error_chain(&e)))?;
        if resp.status().is_success() {
            return Ok(());
        }
        let code = resp.status().as_u16();
        // Slack answers a short word (channel_not_found, invalid_token); keep it for 07-5.
        let word: String = resp
            .text()
            .await
            .unwrap_or_default()
            .chars()
            .take_while(|c| c.is_ascii_alphanumeric() || *c == '_')
            .take(60)
            .collect();
        Err(if word.is_empty() {
            format!("발송 실패: 응답 코드 {code}")
        } else {
            format!("발송 실패: 응답 코드 {code} ({word})")
        })
    }

    /// One attempt, recorded with its number and the time the alert was raised.
    async fn attempt(
        &self,
        channel: &notification_channel::Model,
        alert: &Alert,
        attempt: i16,
    ) -> bool {
        let result = self.send(channel, alert).await;
        let ok = result.is_ok();
        let log = notification_log::ActiveModel {
            channel_id: Set(Some(channel.id)),
            monitor_id: Set(alert.monitor_id),
            incident_id: Set(alert.incident_id),
            event: Set(alert.event()),
            success: Set(ok),
            error: Set(result.err()),
            sent_at: Set(Utc::now().fixed_offset()),
            attempt: Set(Some(attempt)),
            alert_at: Set(Some(alert.at.fixed_offset())),
            system_kind: Set(alert.system_kind()),
            ..Default::default()
        };
        if let Err(e) = log.insert(&self.db).await {
            say_err!("[notify] log insert failed: {e}");
        }
        ok
    }

    /// Sends now; a failure is sent again 1분 later, and if that fails 5분 after it, in the background.
    async fn deliver(&self, channels: Vec<notification_channel::Model>, alert: &Alert) {
        for channel in channels {
            if self.attempt(&channel, alert, 1).await || alert.kind == AlertKind::Test {
                continue;
            }
            let notifier = self.clone();
            let alert = alert.clone();
            tokio::spawn(async move { notifier.retry(&channel, &alert).await });
        }
    }

    async fn retry(&self, channel: &notification_channel::Model, alert: &Alert) {
        for (attempt, gap) in (2..=FINAL_ATTEMPT).zip(retry_offsets()) {
            tokio::time::sleep(std::time::Duration::from_secs(gap)).await;
            if self.attempt(channel, alert, attempt).await {
                return;
            }
        }
    }

    async fn channels(&self, ids: Vec<i32>) -> Vec<notification_channel::Model> {
        if ids.is_empty() {
            return Vec::new();
        }
        notification_channel::Entity::find()
            .filter(notification_channel::Column::Id.is_in(ids))
            .all(&self.db)
            .await
            .unwrap_or_else(|e| {
                say_err!("[notify] channel load failed: {e}");
                Vec::new()
            })
    }

    /// Sends to every channel linked to the monitor and records each attempt.
    pub async fn dispatch(&self, db: &DatabaseConnection, alert: &Alert) {
        let Some(monitor_id) = alert.monitor_id else {
            return;
        };
        let links = match monitor_channel::Entity::find()
            .filter(monitor_channel::Column::MonitorId.eq(monitor_id))
            .all(db)
            .await
        {
            Ok(l) => l,
            Err(e) => {
                say_err!("[notify] channel lookup failed for monitor {monitor_id}: {e}");
                return;
            }
        };
        let ids = links.iter().map(|l| l.channel_id).collect();
        self.deliver(self.channels(ids).await, alert).await;
    }

    /// Sends one alert to the channels of several monitors, once per channel (감시 서버 경고).
    pub async fn dispatch_for_monitors(&self, monitor_ids: Vec<i32>, alert: &Alert) {
        if monitor_ids.is_empty() {
            return;
        }
        let links = monitor_channel::Entity::find()
            .filter(monitor_channel::Column::MonitorId.is_in(monitor_ids))
            .all(&self.db)
            .await
            .unwrap_or_else(|e| {
                say_err!("[notify] channel lookup failed: {e}");
                Vec::new()
            });
        let mut ids: Vec<i32> = links.iter().map(|l| l.channel_id).collect();
        ids.sort_unstable();
        ids.dedup();
        self.deliver(self.channels(ids).await, alert).await;
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::TimeZone;

    fn alert(kind: AlertKind) -> Alert {
        Alert {
            kind,
            monitor_id: Some(1),
            monitor_name: "Golden5 API".to_string(),
            target: Some("https://api.golden5.kr/health".to_string()),
            message: Some("응답 코드 503".to_string()),
            incident_id: Some(7),
            at: Utc.with_ymd_and_hms(2026, 12, 21, 5, 0, 0).unwrap(),
        }
    }

    #[test]
    fn down_text_has_cause_and_kst_time() {
        let t = render(&alert(AlertKind::Down));
        assert_eq!(t.title, "[장애] Golden5 API");
        assert!(t.lines.contains(&"원인: 응답 코드 503".to_string()));
        assert!(
            t.lines
                .iter()
                .any(|l| l == "시작: 2026-12-21 14:00:00 (KST)")
        );
    }

    #[test]
    fn recovery_text_reports_duration() {
        let t = render(&alert(AlertKind::Up {
            down_for: chrono::Duration::minutes(75),
        }));
        assert_eq!(t.title, "[회복] Golden5 API");
        assert!(t.lines.contains(&"장애 시간: 1시간 15분".to_string()));
    }

    #[test]
    fn durations_are_readable() {
        assert_eq!(human_duration(chrono::Duration::seconds(42)), "42초");
        assert_eq!(human_duration(chrono::Duration::minutes(5)), "5분");
        assert_eq!(human_duration(chrono::Duration::minutes(120)), "2시간");
        assert_eq!(human_duration(chrono::Duration::minutes(61)), "1시간 1분");
    }

    #[test]
    fn cert_text_handles_expired() {
        let t = render(&alert(AlertKind::CertExpiring { days_left: -2 }));
        assert!(t.lines.iter().any(|l| l.contains("2일 전에 만료")));
    }

    #[test]
    fn an_alert_links_to_its_screen_once_there_is_an_address() {
        let origin = "https://monitor.devfive.kr";
        let mut a = alert(AlertKind::Down);
        let incident = detail_link(origin, &a);
        assert_eq!(
            incident.as_deref(),
            Some("https://monitor.devfive.kr/incidents/7")
        );
        let mut t = render(&a);
        assert!(!slack_payload(&t).to_string().contains("상세 보기"));
        assert!(!email_body(&t).contains("상세 보기"));
        t.link = incident;
        assert!(
            slack_payload(&t)["text"]
                .as_str()
                .unwrap()
                .ends_with("\n<https://monitor.devfive.kr/incidents/7|상세 보기>")
        );
        let plain = "상세 보기: https://monitor.devfive.kr/incidents/7";
        assert!(jandi_payload(&t).to_string().contains(plain));
        assert!(email_body(&t).contains(plain));

        a.incident_id = None;
        assert_eq!(
            detail_link(origin, &a).as_deref(),
            Some("https://monitor.devfive.kr/monitors/1")
        );
        let server = Alert::probe_outage(Utc::now(), 8, 9);
        assert_eq!(
            detail_link(origin, &server).as_deref(),
            Some("https://monitor.devfive.kr/")
        );
        assert_eq!(detail_link(origin, &alert(AlertKind::Test)), None);
    }

    #[test]
    fn payload_shapes_match_webhook_contracts() {
        let t = render(&alert(AlertKind::Down));
        let s = slack_payload(&t);
        assert!(
            s["text"]
                .as_str()
                .unwrap()
                .starts_with("*[장애] Golden5 API*")
        );
        let j = jandi_payload(&t);
        assert_eq!(j["body"], "[장애] Golden5 API");
        assert_eq!(j["connectColor"], "#E5323F");
        assert!(
            j["connectInfo"][0]["description"]
                .as_str()
                .unwrap()
                .contains("원인")
        );
    }

    #[derive(Debug)]
    struct Outer(std::io::Error);
    impl std::fmt::Display for Outer {
        fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
            f.write_str("error sending request")
        }
    }
    impl std::error::Error for Outer {
        fn source(&self) -> Option<&(dyn std::error::Error + 'static)> {
            Some(&self.0)
        }
    }

    #[test]
    fn errors_keep_their_causes() {
        let e = Outer(std::io::Error::new(
            std::io::ErrorKind::ConnectionRefused,
            "Connection refused (os error 61)",
        ));
        let text = error_chain(&e);
        assert_eq!(
            text,
            "error sending request: Connection refused (os error 61)"
        );
        assert_eq!(
            failure::describe(&format!("발송 실패: {text}")).reason,
            "연결 거부"
        );
    }

    #[test]
    fn email_body_lists_lines_and_signature() {
        let t = render(&alert(AlertKind::Down));
        let b = email_body(&t);
        assert!(b.contains("원인: 응답 코드 503"));
        assert!(b.ends_with("Devup24 서비스 감시 알림"));
        assert_eq!(
            recipients(&json!({"to": ["a@b.kr", "c@d.kr"]})),
            vec!["a@b.kr", "c@d.kr"]
        );
    }

    #[test]
    fn webhook_must_be_https() {
        assert!(webhook_url(&json!({"webhookUrl": "http://x"})).is_err());
        assert!(webhook_url(&json!({})).is_err());
        assert_eq!(
            webhook_url(&json!({"webhookUrl": "https://hooks.slack.com/a"})).unwrap(),
            "https://hooks.slack.com/a"
        );
    }

    #[test]
    fn probe_warning_reads_like_the_banner() {
        let since = chrono::Utc
            .with_ymd_and_hms(2026, 12, 21, 4, 58, 0)
            .unwrap();
        let text = render(&Alert::probe_outage(since, 8, 9));
        assert_eq!(text.title, "[경고] 감시 서버의 인터넷 연결을 확인해 주세요");
        assert_eq!(
            text.lines,
            [
                "13:58부터 외부 대상 9개 중 8개가 함께 실패했습니다.",
                "대상마다 장애 알림을 보내지 않고 이 경고만 보냈습니다.",
            ]
        );
        let alert = Alert::probe_outage(since, 8, 9);
        assert_eq!(alert.event(), NotificationEvent::Down);
        assert_eq!(alert.system_kind().as_deref(), Some("probe_outage"));
        assert_eq!(alert.monitor_id, None);
    }

    #[test]
    fn retries_come_one_and_five_minutes_later() {
        assert_eq!(parse_offsets("60,300"), Some([60, 300]));
        assert_eq!(parse_offsets(" 1 , 3 "), Some([1, 3]));
        assert_eq!(parse_offsets("300,60"), Some([300, 60]));
        assert_eq!(parse_offsets("60"), None);
        assert_eq!(parse_offsets("a,b"), None);
        assert_eq!(FINAL_ATTEMPT, 3);
    }
}
