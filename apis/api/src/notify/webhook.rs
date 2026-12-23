//! 웹훅 (FR-025, SCR-07-10): an alert as JSON to an address of the customer's own, with headers of its
//! own. Its address and the values of its headers are secrets: both are sealed in the config.

use std::collections::BTreeMap;

use chrono::{DateTime, SecondsFormat, Utc};
use reqwest::Url;
use reqwest::header::{HeaderMap, HeaderName, HeaderValue};
use serde_json::{Value, json};

use super::{Alert, AlertKind};
use crate::models::{customer, incident, monitor};
use crate::services::headers;
use crate::services::secrets::{self, Secret};

/// The key file is not the one they were stored with (services/secrets.rs).
pub const LOST: &str = "저장한 받을 주소나 요청 머리글을 읽지 못했습니다";
/// They came in a 설정 파일 without them (FR-042).
pub const EMPTY: &str = "받을 주소나 요청 머리글이 비어 있습니다";
/// What a failed send of this kind begins with: the same answer means something else than from
/// Slack (failure.rs).
pub const MARK: &str = "웹훅 받는 곳: ";

const MOST_HEADERS: usize = 10;
/// Of the request itself.
const NOT_FOR_USE: [&str; 5] = [
    "host",
    "content-type",
    "content-length",
    "connection",
    "transfer-encoding",
];
const CONTENT_TYPE: &str = "application/json; charset=utf-8";

/// Why an address cannot be used (07-10-5).
pub fn check_address(url: &str) -> Result<(), String> {
    let known = Url::parse(url)
        .ok()
        .filter(|u| u.has_host() && (url.starts_with("http://") || url.starts_with("https://")))
        .ok_or("http:// 또는 https://로 시작하는 주소를 넣어 주세요")?;
    if !known.username().is_empty() || known.password().is_some() {
        return Err(
            "아이디와 비밀번호는 주소에 넣을 수 없습니다. 요청 머리글에 넣어 주세요.".to_string(),
        );
    }
    Ok(())
}

/// Why the headers cannot be used (07-10-5).
pub fn check_headers(typed: &BTreeMap<String, String>) -> Result<(), String> {
    if typed.len() > MOST_HEADERS {
        return Err(format!(
            "요청 머리글은 {MOST_HEADERS}개까지 넣을 수 있습니다"
        ));
    }
    let mut seen: Vec<String> = Vec::new();
    for (name, value) in typed {
        let lower = name.to_lowercase();
        if NOT_FOR_USE.contains(&lower.as_str()) {
            return Err(format!("쓸 수 없는 머리글입니다: {name}"));
        }
        if seen.contains(&lower) {
            return Err(format!("같은 머리글이 두 번 있습니다: {name}"));
        }
        if HeaderName::from_bytes(name.as_bytes()).is_err()
            || HeaderValue::from_bytes(value.as_bytes()).is_err()
        {
            return Err("한 줄에 하나씩 ‘이름: 값’으로 넣어 주세요".to_string());
        }
        if value.trim().is_empty() {
            return Err(format!("‘{name}’ 값을 다시 넣어 주세요"));
        }
        seen.push(lower);
    }
    Ok(())
}

/// Where a stored channel sends to, in the clear.
pub fn open(config: &Value) -> Result<(String, HeaderMap), String> {
    let stored = config["webhookUrl"].as_str().unwrap_or_default();
    let of_headers = headers::lost(config.get("requestHeaders"));
    if secrets::is_empty(stored) || of_headers.as_ref().is_some_and(|l| l.empty) {
        return Err(EMPTY.to_string());
    }
    let url = secrets::open(Secret::Webhook, stored).map_err(|_| LOST.to_string())?;
    let opened = headers::open(config.get("requestHeaders")).map_err(|_| LOST.to_string())?;
    let mut out = HeaderMap::new();
    for (name, value) in opened.iter().filter_map(Value::as_object).flatten() {
        let name = HeaderName::from_bytes(name.as_bytes());
        let value = HeaderValue::from_bytes(value.as_str().unwrap_or_default().as_bytes());
        // Both were checked when they were typed.
        if let (Ok(name), Ok(mut value)) = (name, value) {
            value.set_sensitive(true);
            out.insert(name, value);
        }
    }
    out.insert(
        reqwest::header::CONTENT_TYPE,
        HeaderValue::from_static(CONTENT_TYPE),
    );
    Ok((url, out))
}

/// What an alert is about, as it is when it is sent.
pub struct About {
    /// Whose the channel is, whatever the alert is about.
    pub customer: customer::Model,
    pub monitor: Option<monitor::Model>,
    pub incident: Option<incident::Model>,
    /// With an 외부 접속 주소.
    pub incident_link: Option<String>,
    pub page_link: Option<String>,
}

/// Every `event`, in the order of the docs.
#[cfg(test)]
pub const EVENTS: [&str; 6] = [
    "down",
    "up",
    "renotify",
    "certExpiring",
    "probeOutage",
    "test",
];

const fn event(kind: &AlertKind) -> &'static str {
    match kind {
        AlertKind::Down => "down",
        AlertKind::Up { .. } => "up",
        AlertKind::Renotify { .. } => "renotify",
        AlertKind::CertExpiring { .. } => "certExpiring",
        AlertKind::ProbeOutage { .. } => "probeOutage",
        AlertKind::Test => "test",
    }
}

fn utc(at: DateTime<Utc>) -> String {
    at.to_rfc3339_opts(SecondsFormat::Secs, true)
}

/// The body (FR-025 내용). A value there is none of is null, never left out. Within version 1 values
/// are only added.
pub fn payload(
    alert: &Alert,
    attempt: i16,
    title: &str,
    about: &About,
    now: DateTime<Utc>,
) -> Value {
    let incident = about.incident.as_ref().map(|i| {
        let started = i.started_at.with_timezone(&Utc);
        let ended = i.resolved_at.map(|at| at.with_timezone(&Utc));
        let cause = i.cause.as_deref().or(alert.message.as_deref());
        json!({
            "id": i.id,
            "startedAt": utc(started),
            "resolvedAt": ended.map(utc),
            "durationSeconds": (ended.unwrap_or(now) - started).num_seconds().max(0),
            "cause": cause.map(|c| c.chars().take(500).collect::<String>()),
        })
    });
    json!({
        "version": 1,
        "id": alert.id,
        "attempt": attempt,
        "event": event(&alert.kind),
        "sentAt": utc(now),
        "title": title,
        "customer": { "id": about.customer.id, "name": about.customer.name },
        "monitor": about.monitor.as_ref().map(|m| json!({
            "id": m.id, "name": m.name, "kind": m.kind, "target": m.target,
        })),
        "incident": incident,
        "links": { "incident": about.incident_link, "statusPage": about.page_link },
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use rstest::rstest;

    #[test]
    fn an_event_for_each_alert() {
        let hour = chrono::Duration::hours(1);
        let kinds = [
            AlertKind::Down,
            AlertKind::Up { down_for: hour },
            AlertKind::Renotify { down_for: hour },
            AlertKind::CertExpiring { days_left: 7 },
            AlertKind::ProbeOutage {
                since: Utc::now(),
                failed: 8,
                total: 9,
            },
            AlertKind::Test,
        ];
        assert_eq!(kinds.each_ref().map(event), EVENTS);
    }

    #[rstest]
    #[case::https("https://hooks.ganada.or.kr/devup24", None)]
    #[case::inside("http://10.0.0.31:8080/alerts?token=a", None)]
    #[case::no_scheme("hooks.ganada.or.kr/devup24", Some("http:// 또는"))]
    #[case::another("ftp://a.kr/x", Some("http:// 또는"))]
    #[case::nowhere("https://", Some("http:// 또는"))]
    #[case::a_password("https://admin:pass@a.kr", Some("아이디와 비밀번호는"))]
    #[case::a_name("https://admin@a.kr", Some("아이디와 비밀번호는"))]
    fn an_address_is_checked(#[case] url: &str, #[case] says: Option<&str>) {
        match (check_address(url), says) {
            (Ok(()), None) => {}
            (Err(e), Some(says)) => assert!(e.starts_with(says), "{e}"),
            (got, _) => panic!("{url}: {got:?}"),
        }
    }

    #[rstest]
    #[case(&[("Authorization", "Bearer k3y"), ("X-Site-Id", "1024")], None)]
    #[case(&[("Content-Type", "text/plain")], Some("쓸 수 없는 머리글입니다: Content-Type"))]
    #[case(&[("HOST", "a")], Some("쓸 수 없는 머리글입니다: HOST"))]
    #[case(&[("X-Site-Id", "1"), ("x-site-id", "2")], Some("같은 머리글이 두 번 있습니다: x-site-id"))]
    #[case(&[("no name", "1")], Some("한 줄에 하나씩 ‘이름: 값’으로 넣어 주세요"))]
    #[case(&[("X-A", "1\r\nX-B: 2")], Some("한 줄에 하나씩 ‘이름: 값’으로 넣어 주세요"))]
    #[case(&[("X-A", " ")], Some("‘X-A’ 값을 다시 넣어 주세요"))]
    fn headers_are_checked(#[case] typed: &[(&str, &str)], #[case] says: Option<&str>) {
        let typed = typed
            .iter()
            .map(|(n, v)| (n.to_string(), v.to_string()))
            .collect();
        assert_eq!(check_headers(&typed).err().as_deref(), says);
    }

    #[test]
    fn ten_headers_and_no_more() {
        let many = |n: usize| {
            (0..n)
                .map(|i| (format!("X-{i}"), "1".to_string()))
                .collect()
        };
        assert_eq!(check_headers(&many(10)), Ok(()));
        assert_eq!(
            check_headers(&many(11)),
            Err("요청 머리글은 10개까지 넣을 수 있습니다".to_string())
        );
    }
}
