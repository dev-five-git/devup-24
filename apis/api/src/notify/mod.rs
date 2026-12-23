//! Alert delivery to Slack, JANDI, NAVER WORKS, e-mail and webhooks, with a notification_log row per attempt.
//! A failed alert is sent again one and five minutes later (FR-025); the third failure is
//! what the dashboard reports as 알림 발송 실패 (SCR-03-8).

pub mod failure;
pub mod kind;
pub mod naver_works;
pub mod webhook;

use chrono::{DateTime, Utc};
use chrono_tz::Tz;
use sea_orm::{
    ActiveModelTrait, ColumnTrait, DatabaseConnection, DbErr, EntityTrait, QueryFilter, QueryOrder,
    QuerySelect, Set,
};
use serde_json::{Value, json};

use crate::models::notification_channel;
use crate::models::notification_log::{self, NotificationEvent};
use crate::models::{
    customer, incident, monitor, monitor_channel, status_page, status_page_monitor,
};
use crate::services::secrets::{self, Secret};
use crate::services::settings::{self, SmtpSecurity, SmtpSettings};

use kind::ChannelKind;
use naver_works::NaverWorks;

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
    /// The same however often it is sent, and to however many channels (FR-025).
    pub id: String,
    pub kind: AlertKind,
    pub monitor_id: Option<i32>,
    pub monitor_name: String,
    pub target: Option<String>,
    pub message: Option<String>,
    pub incident_id: Option<i32>,
    pub at: DateTime<Utc>,
}

impl Alert {
    pub fn new_id() -> String {
        secrets::random_hex()
    }

    pub fn for_monitor(
        kind: AlertKind,
        m: &monitor::Model,
        message: Option<String>,
        incident_id: Option<i32>,
    ) -> Self {
        Self {
            id: Self::new_id(),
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
            id: Self::new_id(),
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
    /// 상세 보기 and 상태 페이지 (FR-027): only with an 외부 접속 주소 (FR-077).
    pub links: Vec<Link>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Link {
    pub label: &'static str,
    pub url: String,
}

const DETAIL: &str = "상세 보기";
const PAGE: &str = "상태 페이지";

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

/// The zone alerts are written in: the customer's, else the install's (FR-044). A name this
/// build does not know falls back to Korean time.
fn zone(name: &str) -> Tz {
    name.parse().unwrap_or(Tz::Asia__Seoul)
}

fn clock(at: DateTime<Utc>, zone: Tz) -> String {
    at.with_timezone(&zone).format("%H:%M").to_string()
}

/// "2026-12-21 14:00:00 (KST)": the zone's short name, or its offset where it has none.
fn moment(at: DateTime<Utc>, zone: Tz) -> String {
    at.with_timezone(&zone)
        .format("%Y-%m-%d %H:%M:%S (%Z)")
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

/// What is kept of a webhook that got no answer. The address is a secret (NFR-004), and
/// reqwest writes it into its own text.
fn not_sent(e: reqwest::Error) -> String {
    format!("발송 실패: {}", error_chain(&e.without_url()))
}

/// The same for an error recorded up to v0.1.1: "… for url (https://…): …" without the address.
pub fn without_address(error: &str) -> Option<String> {
    let (before, rest) = error.split_once(" for url (")?;
    let after = rest.split_once("): ").map(|(_, cause)| cause);
    Some(match after {
        Some(cause) => format!("{before}: {cause}"),
        None => before.to_string(),
    })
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

/// 실패 이유 in an alert: its first 500 characters (FR-027). The values of a TXT record go on for
/// more.
fn cause(reason: &str) -> String {
    const MOST: usize = 500;
    let mut chars = reason.chars();
    let mut start: String = chars.by_ref().take(MOST).collect();
    if chars.next().is_some() {
        start.push('…');
    }
    format!("원인: {start}")
}

pub fn render(alert: &Alert, zone: Tz) -> Text {
    let name = &alert.monitor_name;
    let mut lines = Vec::new();
    if let Some(t) = &alert.target {
        lines.push(t.clone());
    }
    let (title, color) = match &alert.kind {
        AlertKind::Down => {
            if let Some(m) = &alert.message {
                lines.push(cause(m));
            }
            lines.push(format!("시작: {}", moment(alert.at, zone)));
            (format!("[장애] {name}"), "#E5323F")
        }
        AlertKind::Up { down_for } => {
            lines.push(format!("장애 시간: {}", human_duration(*down_for)));
            lines.push(format!("회복: {}", moment(alert.at, zone)));
            (format!("[회복] {name}"), "#179F5E")
        }
        AlertKind::Renotify { down_for } => {
            if let Some(m) = &alert.message {
                lines.push(cause(m));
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
                clock(*since, zone)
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
        links: vec![],
    }
}

pub fn slack_payload(t: &Text) -> Value {
    let links: Vec<String> = t
        .links
        .iter()
        .map(|l| format!("<{}|{}>", l.url, l.label))
        .collect();
    let mut lines = t.lines.clone();
    if !links.is_empty() {
        lines.push(links.join(" · "));
    }
    json!({ "text": format!("*{}*\n{}", t.title, lines.join("\n")) })
}

/// The lines, and the address itself where a channel has no link text.
fn lines_with_address(t: &Text) -> Vec<String> {
    let mut lines = t.lines.clone();
    lines.extend(t.links.iter().map(|l| format!("{}: {}", l.label, l.url)));
    lines
}

/// The key file is not the one it was stored with (services/secrets.rs).
const WEBHOOK_LOST: &str = "저장한 웹훅 주소를 읽지 못했습니다";
/// It came in a 설정 파일 without it (FR-042).
const WEBHOOK_EMPTY: &str = "웹훅 주소가 비어 있습니다";
const PASSWORD_LOST: &str = "저장한 메일 비밀번호를 읽지 못했습니다";

pub fn jandi_payload(t: &Text) -> Value {
    json!({
        "body": t.title,
        "connectColor": t.color,
        "connectInfo": [{ "title": t.title, "description": lines_with_address(t).join("\n") }]
    })
}

/// The webhook of a stored channel, in the clear.
fn webhook_url(config: &Value) -> Result<String, String> {
    let stored = config
        .get("webhookUrl")
        .and_then(Value::as_str)
        .unwrap_or_default();
    if secrets::is_empty(stored) {
        return Err(WEBHOOK_EMPTY.to_string());
    }
    secrets::open(Secret::Webhook, stored)
        .map_err(|_| WEBHOOK_LOST.to_string())
        .and_then(|url| {
            if url.starts_with("https://") {
                Ok(url)
            } else {
                Err("웹훅 주소가 없거나 https://로 시작하지 않습니다".to_string())
            }
        })
}

/// Cheap to clone: the HTTP client and the pool are shared.
#[derive(Clone)]
pub struct Notifier {
    http: reqwest::Client,
    works: NaverWorks,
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

pub fn recipients(config: &Value) -> Vec<String> {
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
    if smtp.password_lost {
        return Err(PASSWORD_LOST.to_string());
    }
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
            // A POST led elsewhere arrives as an empty GET, and its 200 read as sent (FR-025).
            .redirect(reqwest::redirect::Policy::none())
            .build()
            .expect("the HTTP client of alerts");
        Self {
            works: NaverWorks::new(http.clone()),
            http,
            db,
        }
    }

    /// `attempt` counts from 1.
    pub async fn send(
        &self,
        channel: &notification_channel::Model,
        alert: &Alert,
        attempt: i16,
    ) -> Result<(), String> {
        // An alert in Korean time or without its links is better than none.
        let about = match alert.monitor_id {
            Some(id) => monitor::Entity::find_by_id(id)
                .one(&self.db)
                .await
                .ok()
                .flatten(),
            None => None,
        };
        let timezone = settings::timezone_of(&self.db, about.as_ref().map(|m| m.customer_id))
            .await
            .unwrap_or_default();
        let customer = customer::Entity::find_by_id(channel.customer_id)
            .one(&self.db)
            .await;
        // Whose it is, also with a lone customer: with a second one no title changes (FR-027).
        let mut named = alert.clone();
        if let (Some(_), Ok(Some(c))) = (alert.monitor_id, &customer) {
            named.monitor_name = format!("{} · {}", c.name, alert.monitor_name);
        }
        let mut text = render(&named, zone(&timezone));
        text.links = self.links(alert).await.unwrap_or_else(|e| {
            say_err!("[notify] links left out: {e}");
            vec![]
        });
        match ChannelKind::of(channel) {
            ChannelKind::Slack => {
                self.post(&webhook_url(&channel.config)?, &slack_payload(&text), None)
                    .await
            }
            ChannelKind::Jandi => {
                self.post(
                    &webhook_url(&channel.config)?,
                    &jandi_payload(&text),
                    Some("application/vnd.tosslab.jandi-v2+json"),
                )
                .await
            }
            ChannelKind::Webhook => self
                .post_json(channel, alert, attempt, (customer, about), &text)
                .await
                .map_err(|e| format!("{}{e}", webhook::MARK)),
            ChannelKind::NaverWorks => {
                let account = naver_works::account(&channel.config)?;
                if cfg!(feature = "demo") {
                    return Ok(());
                }
                if alert.kind == AlertKind::Test {
                    self.works.try_out(&account, &text).await
                } else {
                    self.works.send(&account, &text).await
                }
            }
            ChannelKind::Email => {
                let smtp = settings::smtp(&self.db)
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

    /// 상세 보기, and the first made of the published 상태 페이지 that show the monitor.
    async fn links(&self, alert: &Alert) -> Result<Vec<Link>, DbErr> {
        let Some(origin) = settings::external_url(&self.db).await? else {
            return Ok(vec![]);
        };
        let mut links: Vec<Link> = detail_link(&origin, alert)
            .into_iter()
            .map(|url| Link { label: DETAIL, url })
            .collect();
        if let Some(monitor_id) = alert.monitor_id {
            let shown_on: Vec<i32> = status_page_monitor::Entity::find()
                .select_only()
                .column(status_page_monitor::Column::StatusPageId)
                .filter(status_page_monitor::Column::MonitorId.eq(monitor_id))
                .into_tuple()
                .all(&self.db)
                .await?;
            let first = status_page::Entity::find()
                .filter(status_page::Column::Id.is_in(shown_on))
                .filter(status_page::Column::IsPublished.eq(true))
                .order_by_asc(status_page::Column::Id)
                .one(&self.db)
                .await?;
            links.extend(first.map(|page| Link {
                label: PAGE,
                url: format!("{origin}/status/{}", page.slug),
            }));
        }
        Ok(links)
    }

    /// 웹훅: what happened as it is now, read again for each attempt.
    async fn post_json(
        &self,
        channel: &notification_channel::Model,
        alert: &Alert,
        attempt: i16,
        (customer, monitor): (
            Result<Option<customer::Model>, DbErr>,
            Option<monitor::Model>,
        ),
        text: &Text,
    ) -> Result<(), String> {
        let (url, headers) = webhook::open(&channel.config)?;
        let not_made = |e: DbErr| format!("보낼 내용을 만들지 못했습니다: {e}");
        let customer = customer
            .map_err(not_made)?
            .ok_or("알림 채널의 고객이 없습니다")?;
        let incident = match alert.incident_id {
            Some(id) => incident::Entity::find_by_id(id)
                .one(&self.db)
                .await
                .map_err(not_made)?,
            None => None,
        };
        let link = |label: &str| {
            let found = text.links.iter().find(|l| l.label == label);
            found.map(|l| l.url.clone())
        };
        let about = webhook::About {
            customer,
            monitor,
            incident,
            incident_link: alert.incident_id.and_then(|_| link(DETAIL)),
            page_link: link(PAGE),
        };
        let body = webhook::payload(alert, attempt, &text.title, &about, Utc::now());
        if cfg!(feature = "demo") {
            return Ok(());
        }
        let request = self.http.post(url).headers(headers).body(body.to_string());
        let status = request.send().await.map_err(not_sent)?.status();
        // What it says besides is nobody's here (유진 12/23).
        if status.is_success() {
            Ok(())
        } else {
            Err(format!("발송 실패: 응답 코드 {}", status.as_u16()))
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
        let resp = req.send().await.map_err(not_sent)?;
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
        let result = self.send(channel, alert, attempt).await;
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
    use rstest::rstest;
    use std::sync::{Arc, Mutex};
    use vespera::axum::Router;
    use vespera::axum::http::{HeaderMap, Method, StatusCode};
    use vespera::axum::response::IntoResponse;
    use vespera::axum::routing::{any, post};

    use crate::services::summaries::testing;

    fn alert(kind: AlertKind) -> Alert {
        Alert {
            id: "a1".to_string(),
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
        let t = render(&alert(AlertKind::Down), Tz::Asia__Seoul);
        assert_eq!(t.title, "[장애] Golden5 API");
        assert!(t.lines.contains(&"원인: 응답 코드 503".to_string()));
        assert!(
            t.lines
                .iter()
                .any(|l| l == "시작: 2026-12-21 14:00:00 (KST)")
        );
    }

    #[test]
    fn a_long_cause_is_cut() {
        let of = |n: usize| cause(&"가".repeat(n));
        assert_eq!(of(500), format!("원인: {}", "가".repeat(500)));
        assert_eq!(of(501), format!("원인: {}…", "가".repeat(500)));
    }

    #[test]
    fn recovery_text_reports_duration() {
        let t = render(
            &alert(AlertKind::Up {
                down_for: chrono::Duration::minutes(75),
            }),
            Tz::Asia__Seoul,
        );
        assert_eq!(t.title, "[회복] Golden5 API");
        assert!(t.lines.contains(&"장애 시간: 1시간 15분".to_string()));
    }

    // 05:00 UTC on 2026-12-21.
    #[rstest]
    #[case("Asia/Seoul", "2026-12-21 14:00:00 (KST)")]
    #[case("Europe/London", "2026-12-21 05:00:00 (GMT)")]
    #[case::no_short_name("Asia/Kathmandu", "2026-12-21 10:45:00 (+0545)")]
    #[case::unknown_is_korean("Mars/Base", "2026-12-21 14:00:00 (KST)")]
    fn times_are_the_customers(#[case] name: &str, #[case] expected: &str) {
        assert_eq!(moment(alert(AlertKind::Down).at, zone(name)), expected);
    }

    #[tokio::test]
    async fn links_name_the_first_published_page_of_the_monitor() {
        use crate::services::summaries::testing;
        let db = testing::db().await;
        let m = testing::monitor(&db).await;
        let notifier = Notifier::new(db.clone());
        let a = Alert::for_monitor(AlertKind::Down, &m, None, None);
        assert_eq!(notifier.links(&a).await.unwrap(), vec![], "no address yet");
        settings::put(&db, settings::EXTERNAL_URL_KEY, &"https://a.com")
            .await
            .unwrap();
        let labels =
            |links: Vec<Link>| -> Vec<String> { links.into_iter().map(|l| l.url).collect() };
        let detail = format!("https://a.com/monitors/{}", m.id);
        assert_eq!(
            labels(notifier.links(&a).await.unwrap()),
            vec![detail.clone()]
        );
        for (slug, published) in [("hidden", false), ("first", true), ("second", true)] {
            let page = status_page::ActiveModel {
                customer_id: Set(m.customer_id),
                slug: Set(slug.to_string()),
                title: Set(slug.to_string()),
                is_published: Set(published),
                created_at: Set(Utc::now().fixed_offset()),
                ..Default::default()
            }
            .insert(&db)
            .await
            .unwrap();
            status_page_monitor::ActiveModel {
                status_page_id: Set(page.id),
                monitor_id: Set(m.id),
                sort_order: Set(0),
                ..Default::default()
            }
            .insert(&db)
            .await
            .unwrap();
        }
        assert_eq!(
            labels(notifier.links(&a).await.unwrap()),
            vec![detail, "https://a.com/status/first".to_string()]
        );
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
        let t = render(
            &alert(AlertKind::CertExpiring { days_left: -2 }),
            Tz::Asia__Seoul,
        );
        assert!(t.lines.iter().any(|l| l.contains("2일 전에 만료")));
    }

    #[test]
    fn an_alert_links_to_its_screen_once_there_is_an_address() {
        let origin = "https://monitor.devfive.kr";
        let a = alert(AlertKind::Down);
        let incident = detail_link(origin, &a);
        assert_eq!(
            incident.as_deref(),
            Some("https://monitor.devfive.kr/incidents/7")
        );
        let mut t = render(&a, Tz::Asia__Seoul);
        assert!(!slack_payload(&t).to_string().contains("상세 보기"));
        assert!(!email_body(&t).contains("상세 보기"));
        t.links = vec![
            Link {
                label: "상세 보기",
                url: incident.unwrap(),
            },
            Link {
                label: "상태 페이지",
                url: format!("{origin}/status/devfive"),
            },
        ];
        assert!(
            slack_payload(&t)["text"]
                .as_str()
                .unwrap()
                .ends_with(
                    "\n<https://monitor.devfive.kr/incidents/7|상세 보기> · <https://monitor.devfive.kr/status/devfive|상태 페이지>"
                )
        );
        for plain in [
            "상세 보기: https://monitor.devfive.kr/incidents/7",
            "상태 페이지: https://monitor.devfive.kr/status/devfive",
        ] {
            assert!(jandi_payload(&t).to_string().contains(plain));
            assert!(email_body(&t).contains(plain));
        }
    }

    #[rstest]
    #[case::incident(alert(AlertKind::Down), Some("https://a.com/incidents/7"))]
    #[case::monitor(
        Alert { incident_id: None, ..alert(AlertKind::Down) },
        Some("https://a.com/monitors/1")
    )]
    #[case::this_server(Alert::probe_outage(Utc::now(), 8, 9), Some("https://a.com/"))]
    #[case::test(alert(AlertKind::Test), None)]
    fn an_alert_leads_to_its_own_screen(#[case] about: Alert, #[case] expected: Option<&str>) {
        assert_eq!(detail_link("https://a.com", &about).as_deref(), expected);
    }

    #[test]
    fn payload_shapes_match_webhook_contracts() {
        let t = render(&alert(AlertKind::Down), Tz::Asia__Seoul);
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

    /// A service that has moved: /old names /new, which takes whatever comes. What /new was sent.
    async fn moved(code: u16) -> (String, Arc<Mutex<Vec<String>>>) {
        let came = Arc::new(Mutex::new(Vec::new()));
        let seen = came.clone();
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let at = format!("http://{}", listener.local_addr().unwrap());
        let app = Router::new()
            .route(
                "/old",
                any(move || async move {
                    let status = StatusCode::from_u16(code).unwrap();
                    (status, [("location", "/new")]).into_response()
                }),
            )
            .route(
                "/new",
                any(move |method: Method, body: String| async move {
                    seen.lock().unwrap().push(format!("{method} {body}"));
                }),
            );
        tokio::spawn(async move { vespera::axum::serve(listener, app).await.unwrap() });
        (at, came)
    }

    /// 301 turned the POST into a GET without the alert, and the 200 to that read as sent (유진 12/22).
    #[rstest]
    #[tokio::test]
    async fn a_moved_webhook_is_no_success(#[values(301, 302, 303, 307, 308)] code: u16) {
        let (at, came) = moved(code).await;
        let db = testing::db().await;
        let sent = Notifier::new(db)
            .post(&format!("{at}/old"), &json!({ "text": "장애" }), None)
            .await;
        assert_eq!(
            (sent, came.lock().unwrap().clone()),
            (Err(format!("발송 실패: 응답 코드 {code}")), vec![])
        );
    }

    /// The customer's own server: refuses the first `refuses` requests, and keeps every one.
    async fn receiver(refuses: usize) -> (String, Arc<Mutex<Vec<(HeaderMap, Value)>>>) {
        let came = Arc::new(Mutex::new(Vec::new()));
        let seen = came.clone();
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let at = format!(
            "http://{}/alerts?token=s3cret",
            listener.local_addr().unwrap()
        );
        let app = Router::new().route(
            "/alerts",
            post(move |headers: HeaderMap, body: String| async move {
                let mut seen = seen.lock().unwrap();
                seen.push((headers, serde_json::from_str(&body).unwrap()));
                if seen.len() <= refuses {
                    (
                        StatusCode::INTERNAL_SERVER_ERROR,
                        "s3cret of the other side",
                    )
                } else {
                    (StatusCode::NO_CONTENT, "")
                }
            }),
        );
        tokio::spawn(async move { vespera::axum::serve(listener, app).await.unwrap() });
        (at, came)
    }

    /// A 웹훅 of the monitor's customer.
    async fn hook(
        db: &DatabaseConnection,
        customer_id: i32,
        url: &str,
    ) -> notification_channel::Model {
        let headers = [("Authorization", "Bearer k3y"), ("X-Site-Id", "1024")]
            .map(|(n, v)| (n.to_string(), v.to_string()))
            .into();
        let headers = crate::services::headers::seal(Some(&headers), None).unwrap();
        let (kind, service) = ChannelKind::Webhook.stored();
        notification_channel::ActiveModel {
            customer_id: Set(customer_id),
            name: Set("사내 알림 서버".to_string()),
            kind: Set(kind),
            service: Set(service),
            config: Set(json!({
                "webhookUrl": secrets::seal(Secret::Webhook, url), "requestHeaders": headers,
            })),
            is_default: Set(false),
            created_at: Set(Utc::now().fixed_offset()),
            ..Default::default()
        }
        .insert(db)
        .await
        .unwrap()
    }

    /// 장애와 회복 때 정한 JSON이 오고, 다시 보낸 알림의 id가 같다 (FR-025).
    #[tokio::test]
    async fn a_webhook_is_sent_what_happened() {
        let db = testing::db().await;
        let m = testing::monitor(&db).await;
        let (url, came) = receiver(1).await;
        let channel = hook(&db, m.customer_id, &url).await;
        let notifier = Notifier::new(db.clone());
        let started = Utc.with_ymd_and_hms(2026, 12, 23, 5, 2, 0).unwrap();
        let open = incident::ActiveModel {
            monitor_id: Set(m.id),
            started_at: Set(started.fixed_offset()),
            cause: Set(Some("가".repeat(600))),
            ..Default::default()
        }
        .insert(&db)
        .await
        .unwrap();
        let down = Alert::for_monitor(AlertKind::Down, &m, None, Some(open.id));
        assert!(!notifier.attempt(&channel, &down, 1).await);
        let address = "https://monitor.example.com";
        settings::put(&db, settings::EXTERNAL_URL_KEY, &address)
            .await
            .unwrap();
        assert!(notifier.attempt(&channel, &down, 2).await);
        let mut closed: incident::ActiveModel = open.clone().into();
        let ended = started + chrono::Duration::seconds(183);
        closed.resolved_at = Set(Some(ended.fixed_offset()));
        closed.update(&db).await.unwrap();
        let down_for = chrono::Duration::seconds(183);
        let up = Alert::for_monitor(AlertKind::Up { down_for }, &m, None, Some(open.id));
        assert!(notifier.attempt(&channel, &up, 1).await);

        let came = came.lock().unwrap().clone();
        let (headers, first) = &came[0];
        for (name, value) in [
            ("content-type", "application/json; charset=utf-8"),
            ("authorization", "Bearer k3y"),
            ("x-site-id", "1024"),
            ("user-agent", concat!("Devup24/", env!("CARGO_PKG_VERSION"))),
        ] {
            assert_eq!(headers.get_all(name).iter().collect::<Vec<_>>(), [value]);
        }
        let mut wanted = json!({
            "version": 1,
            "id": down.id,
            "attempt": 1,
            "event": "down",
            "sentAt": first["sentAt"],
            "title": "[장애] 요약 시험 · 야간 백업",
            "customer": { "id": m.customer_id, "name": "요약 시험" },
            "monitor": { "id": m.id, "name": "야간 백업", "kind": "heartbeat", "target": null },
            "incident": {
                "id": open.id, "startedAt": "2026-12-23T05:02:00Z", "resolvedAt": null,
                "durationSeconds": first["incident"]["durationSeconds"], "cause": "가".repeat(500),
            },
            "links": { "incident": null, "statusPage": null },
        });
        assert_eq!(first, &wanted);
        let seconds = first["sentAt"].as_str().unwrap();
        assert!(seconds.len() == 20 && seconds.ends_with('Z'), "{seconds}");
        // Again: the same id, and what there is by now.
        let (_, again) = &came[1];
        wanted["attempt"] = json!(2);
        wanted["sentAt"] = again["sentAt"].clone();
        wanted["incident"]["durationSeconds"] = again["incident"]["durationSeconds"].clone();
        wanted["links"]["incident"] =
            json!(format!("https://monitor.example.com/incidents/{}", open.id));
        assert_eq!(again, &wanted);
        let (_, over) = &came[2];
        assert_ne!(over["id"], first["id"]);
        assert_eq!(
            (&over["event"], &over["title"]),
            (&json!("up"), &json!("[회복] 요약 시험 · 야간 백업"))
        );
        assert_eq!(
            (
                &over["incident"]["resolvedAt"],
                &over["incident"]["durationSeconds"]
            ),
            (&json!("2026-12-23T05:05:03Z"), &json!(183))
        );

        // Nothing of its address, of its headers or of the answer is in the record.
        let logs = notification_log::Entity::find().all(&db).await.unwrap();
        assert_eq!(
            logs[0].error.as_deref(),
            Some("웹훅 받는 곳: 발송 실패: 응답 코드 500")
        );
        let kept = format!("{logs:?}{channel:?}");
        for secret in ["s3cret", "k3y", "1024", "127.0.0.1"] {
            assert!(!kept.contains(secret), "{secret} in {kept}");
        }
    }

    /// 없는 값은 빼지 않고 null로, 고객은 늘 채널의 고객 (FR-025).
    #[tokio::test]
    async fn a_webhook_has_every_value_whatever_happened() {
        let db = testing::db().await;
        let m = testing::monitor(&db).await;
        let (url, came) = receiver(0).await;
        let channel = hook(&db, m.customer_id, &url).await;
        let notifier = Notifier::new(db.clone());
        let down_for = chrono::Duration::hours(1);
        let test = Alert {
            incident_id: None,
            monitor_id: None,
            ..alert(AlertKind::Test)
        };
        for about in [
            Alert::for_monitor(AlertKind::Renotify { down_for }, &m, None, None),
            Alert::for_monitor(AlertKind::CertExpiring { days_left: 7 }, &m, None, None),
            Alert::probe_outage(Utc::now(), 8, 9),
            test,
        ] {
            assert_eq!(notifier.send(&channel, &about, 1).await, Ok(()));
        }
        let told: Vec<_> = came
            .lock()
            .unwrap()
            .iter()
            .map(|(_, b)| {
                let mut names: Vec<_> = b.as_object().unwrap().keys().cloned().collect();
                names.sort();
                assert_eq!(
                    names.join(" "),
                    "attempt customer event id incident links monitor sentAt title version"
                );
                assert_eq!(b["customer"]["name"], "요약 시험");
                assert_eq!(b["incident"], Value::Null);
                (
                    b["event"].as_str().unwrap().to_string(),
                    b["title"].as_str().unwrap().to_string(),
                    !b["monitor"].is_null(),
                )
            })
            .collect();
        let wanted = [
            (
                "renotify",
                "[장애 계속] 요약 시험 · 야간 백업 · 1시간째",
                true,
            ),
            (
                "certExpiring",
                "[인증서 만료 예정] 요약 시험 · 야간 백업",
                true,
            ),
            (
                "probeOutage",
                "[경고] 감시 서버의 인터넷 연결을 확인해 주세요",
                false,
            ),
            ("test", "[시험] Devup24 알림", false),
        ]
        .map(|(e, t, m)| (e.to_string(), t.to_string(), m));
        assert_eq!(told, wanted);
    }

    /// Neither is anything sent half: a token that cannot be read is no reason to go without it.
    #[tokio::test]
    async fn a_webhook_that_cannot_be_read_sends_nothing() {
        let db = testing::db().await;
        let m = testing::monitor(&db).await;
        let (url, came) = receiver(0).await;
        let channel = hook(&db, m.customer_id, &url).await;
        for (name, value, says) in [
            ("Authorization", "enc:v1:AAAA", webhook::LOST),
            ("Authorization", secrets::EMPTY, webhook::EMPTY),
        ] {
            let mut c = channel.clone();
            c.config["requestHeaders"][name] = json!(value);
            let sent = Notifier::new(db.clone())
                .send(&c, &alert(AlertKind::Test), 1)
                .await;
            assert_eq!(sent, Err(format!("{}{says}", webhook::MARK)));
        }
        assert!(came.lock().unwrap().is_empty());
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

    #[tokio::test]
    async fn a_webhook_without_an_answer_keeps_its_address_out_of_the_record() {
        // Bound and dropped: nothing listens there.
        let port = std::net::TcpListener::bind("127.0.0.1:0")
            .unwrap()
            .local_addr()
            .unwrap()
            .port();
        let url = format!("https://127.0.0.1:{port}/services/T03K9/B000/s3cret");
        let send = async || reqwest::Client::new().post(&url).send().await.unwrap_err();
        // What v0.1.1 kept, and what is left of it.
        let old = format!("발송 실패: {}", error_chain(&send().await));
        assert!(old.contains("s3cret"), "{old}");
        for text in [not_sent(send().await), without_address(&old).unwrap()] {
            assert!(
                !text.contains("s3cret") && !text.contains("127.0.0.1"),
                "{text}"
            );
            assert_eq!(failure::describe(&text).reason, "연결 거부", "{text}");
        }
    }

    #[rstest]
    #[case::at_the_end("a for url (https://b.kr/c)", Some("a"))]
    #[case::a_bracket_in_it("a for url (https://b.kr/(c)/d): e: f", Some("a: e: f"))]
    #[case::none_in_it("발송 실패: 응답 코드 404 (no_service)", None)]
    fn an_address_leaves_a_recorded_error(#[case] error: &str, #[case] left: Option<&str>) {
        assert_eq!(without_address(error).as_deref(), left);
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
        let t = render(&alert(AlertKind::Down), Tz::Asia__Seoul);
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
            webhook_url(&json!({"webhookUrl": "enc:v1:AAAA"})),
            Err(WEBHOOK_LOST.to_string())
        );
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
        let text = render(&Alert::probe_outage(since, 8, 9), Tz::Asia__Seoul);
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
