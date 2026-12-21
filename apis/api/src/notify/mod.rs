//! Alert delivery to Slack, JANDI and e-mail, with a notification_log row per attempt.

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
    Up { down_for: chrono::Duration },
    Renotify { down_for: chrono::Duration },
    CertExpiring { days_left: i64 },
    Test,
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
        }
    }
}

/// Text shown in every channel. Korean copy follows the wireframe tone.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Text {
    pub title: String,
    pub lines: Vec<String>,
    pub color: &'static str,
}

fn kst(at: DateTime<Utc>) -> String {
    let offset = FixedOffset::east_opt(9 * 3600).expect("valid offset");
    at.with_timezone(&offset)
        .format("%Y-%m-%d %H:%M:%S (KST)")
        .to_string()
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
            (format!("[장애] {name}"), "#E5484D")
        }
        AlertKind::Up { down_for } => {
            lines.push(format!("장애 시간: {}", human_duration(*down_for)));
            lines.push(format!("회복: {}", kst(alert.at)));
            (format!("[회복] {name}"), "#30A46C")
        }
        AlertKind::Renotify { down_for } => {
            if let Some(m) = &alert.message {
                lines.push(format!("원인: {m}"));
            }
            (
                format!("[장애 계속] {name} · {}째", human_duration(*down_for)),
                "#E5484D",
            )
        }
        AlertKind::CertExpiring { days_left } => {
            let when = if *days_left < 0 {
                format!("인증서가 {}일 전에 만료되었습니다", -days_left)
            } else {
                format!("인증서 만료까지 {days_left}일 남았습니다")
            };
            lines.push(when);
            (format!("[인증서 만료 예정] {name}"), "#F5A524")
        }
        AlertKind::Test => {
            lines.push("알림 채널 설정이 맞는지 확인하는 시험 알림입니다.".to_string());
            ("[시험] Devup24 알림".to_string(), "#552AFF")
        }
    };
    Text {
        title,
        lines,
        color,
    }
}

pub fn slack_payload(t: &Text) -> Value {
    json!({ "text": format!("*{}*\n{}", t.title, t.lines.join("\n")) })
}

pub fn jandi_payload(t: &Text) -> Value {
    json!({
        "body": t.title,
        "connectColor": t.color,
        "connectInfo": [{ "title": t.title, "description": t.lines.join("\n") }]
    })
}

fn webhook_url(config: &Value) -> Result<&str, String> {
    config
        .get("webhookUrl")
        .and_then(Value::as_str)
        .filter(|u| u.starts_with("https://"))
        .ok_or_else(|| "웹훅 주소가 없거나 https://로 시작하지 않습니다".to_string())
}

pub struct Notifier {
    http: reqwest::Client,
    db: DatabaseConnection,
}

pub fn email_body(t: &Text) -> String {
    let mut body = t.lines.join(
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
        let text = render(alert);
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
        let mut req = self.http.post(url).json(body);
        if let Some(a) = accept {
            req = req.header(reqwest::header::ACCEPT, a);
        }
        let resp = req.send().await.map_err(|e| format!("발송 실패: {e}"))?;
        if resp.status().is_success() {
            Ok(())
        } else {
            Err(format!("발송 실패: 응답 코드 {}", resp.status().as_u16()))
        }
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
                eprintln!("[notify] channel lookup failed for monitor {monitor_id}: {e}");
                return;
            }
        };
        if links.is_empty() {
            return;
        }
        let ids: Vec<i32> = links.iter().map(|l| l.channel_id).collect();
        let channels = match notification_channel::Entity::find()
            .filter(notification_channel::Column::Id.is_in(ids))
            .all(db)
            .await
        {
            Ok(c) => c,
            Err(e) => {
                eprintln!("[notify] channel load failed for monitor {monitor_id}: {e}");
                return;
            }
        };
        for channel in channels {
            let result = self.send(&channel, alert).await;
            let log = notification_log::ActiveModel {
                channel_id: Set(Some(channel.id)),
                monitor_id: Set(Some(monitor_id)),
                incident_id: Set(alert.incident_id),
                event: Set(alert.event()),
                success: Set(result.is_ok()),
                error: Set(result.err()),
                sent_at: Set(Utc::now().fixed_offset()),
                ..Default::default()
            };
            if let Err(e) = log.insert(db).await {
                eprintln!("[notify] log insert failed: {e}");
            }
        }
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
        assert_eq!(j["connectColor"], "#E5484D");
        assert!(
            j["connectInfo"][0]["description"]
                .as_str()
                .unwrap()
                .contains("원인")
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
}
