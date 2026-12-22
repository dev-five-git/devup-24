//! One check run per monitor kind. Every function returns an Outcome and never panics;
//! network and parse failures become ok=false with a readable message.

use std::collections::HashMap;
use std::net::{IpAddr, SocketAddr};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use chrono::{DateTime, Utc};
use serde_json::Value;
use vespera::axum::http::header::CONTENT_TYPE;

use crate::models::monitor::{self, DnsRecordType, HttpMethod, MonitorKind};
use crate::services::headers;
use crate::services::secrets::Unreadable;

/// Keyword condition of a web monitor (stored as monitor.keyword_absent).
#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize, serde::Deserialize, vespera::Schema)]
#[serde(rename_all = "camelCase")]
pub enum KeywordRule {
    /// Healthy when the text is found.
    Present,
    /// Healthy when the text is not found.
    Absent,
}

impl KeywordRule {
    pub fn from_absent(absent: Option<bool>) -> Self {
        if absent == Some(true) {
            Self::Absent
        } else {
            Self::Present
        }
    }
}

/// 05-3 비교 방법 of a JSON monitor (stored as text in monitor.json_operator).
#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize, serde::Deserialize, vespera::Schema)]
#[serde(rename_all = "camelCase")]
pub enum JsonOperator {
    /// 같음
    Eq,
    /// 다름
    Ne,
    /// 포함
    Contains,
    /// 크다 (numbers)
    Gt,
    /// 작다 (numbers)
    Lt,
}

impl JsonOperator {
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::Eq => "eq",
            Self::Ne => "ne",
            Self::Contains => "contains",
            Self::Gt => "gt",
            Self::Lt => "lt",
        }
    }

    /// Reads the stored text; anything unknown (or none) compares as 같음.
    pub fn parse(stored: Option<&str>) -> Option<Self> {
        Some(match stored? {
            "ne" => Self::Ne,
            "contains" => Self::Contains,
            "gt" => Self::Gt,
            "lt" => Self::Lt,
            "eq" => Self::Eq,
            _ => return None,
        })
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct Outcome {
    pub ok: bool,
    pub latency_ms: Option<i32>,
    pub status_code: Option<i32>,
    /// Detail kept on the check record (may carry the OS or library error text).
    pub message: Option<String>,
    /// Short Korean wording for events, incidents and alerts when the detail is too raw.
    pub summary: Option<String>,
    pub cert_expires_at: Option<DateTime<Utc>>,
    /// Issuer of the server certificate (organization, else common name).
    pub cert_issuer: Option<String>,
    /// Batch-job signals: the msg sent with the push.
    pub note: Option<String>,
    /// Batch-job signals: how long the job ran (ping, seconds).
    pub duration_seconds: Option<i32>,
    /// What the check saw, for 지금 시험: the JSON value, or the DNS answers.
    pub observed: Vec<String>,
    /// Ping: replies received and pings sent.
    pub replies: Option<(i32, i32)>,
    /// JSON: the body as received (first BODY_BYTES), for [응답 보기] (05-3). The screen lays it
    /// out, shows its first 4KB and reads 꺼낸 값 from it as the 값 위치 is typed.
    pub body: Option<String>,
    /// What was received instead of the text or JSON value, for [받은 내용 보기] (FR-010).
    pub received: Option<String>,
}

/// How much of a page is read for the keyword (FR-010).
pub const READ_BYTES: usize = 1024 * 1024;
/// How much of a JSON answer is read: cut short, its value cannot be told at all.
pub const JSON_BYTES: usize = 5 * READ_BYTES;
const JSON_TOO_LONG: &str = "응답이 5MB를 넘어 값을 확인하지 못했습니다";

/// How much of a JSON body [응답 보기] gets: enough to read 꺼낸 값 from any usual answer.
pub const BODY_BYTES: usize = 256 * 1024;

/// How much of what was received a failed check keeps (FR-010).
const RECEIVED_CHARS: usize = 200;

/// The first characters of a body as they came, with … when there is more. Without NUL, which
/// Postgres takes in no text.
fn first_part(body: &str) -> String {
    let mut chars = body.trim().chars().filter(|c| *c != '\0');
    let mut start: String = chars.by_ref().take(RECEIVED_CHARS).collect();
    if chars.next().is_some() {
        start.push('…');
    }
    start
}

/// '203.0.113.7 → 203.0.113.10' when a lookup answered something else than the one before: only
/// the values that went and came (명세 49:47870). Their order says nothing.
pub fn dns_change(before: &[String], now: &[String]) -> Option<String> {
    let missing = |from: &[String], of: &[String]| {
        let gone: Vec<&str> = of
            .iter()
            .filter(|v| !from.iter().any(|w| w.eq_ignore_ascii_case(v)))
            .map(String::as_str)
            .collect();
        if gone.is_empty() {
            "없음".to_string()
        } else {
            gone.join(", ")
        }
    };
    let (went, came) = (missing(now, before), missing(before, now));
    (went != came).then(|| format!("{went} → {came}"))
}

/// 내용 of a check. The change of a value stands beside it and has the new one: a failure then
/// leaves out '실제 …' (명세 49:47870).
pub fn beside_change(text: String, ok: bool, change: Option<&str>) -> String {
    if change.is_some() && !ok {
        DIFFERENT.to_string()
    } else {
        text
    }
}

/// The body for [응답 보기], cut at BODY_BYTES on a character boundary.
pub fn body_for_screen(body: &str) -> String {
    if body.len() <= BODY_BYTES {
        return body.to_string();
    }
    let mut end = BODY_BYTES;
    while !body.is_char_boundary(end) {
        end -= 1;
    }
    body[..end].to_string()
}

impl Outcome {
    fn fail(message: impl Into<String>) -> Self {
        Self {
            ok: false,
            message: Some(message.into()),
            ..Self::default()
        }
    }

    /// A failure whose detail is too raw for people: `summary` is what events and alerts show.
    fn fail_as(summary: impl Into<String>, detail: impl Into<String>) -> Self {
        Self {
            summary: Some(summary.into()),
            ..Self::fail(detail)
        }
    }

    /// Text for events, incidents and alerts (실패 이유 문구): the summary when there is one,
    /// '접속 실패' for any other failure, the message for a success.
    pub fn headline(&self) -> Option<String> {
        if self.summary.is_some() {
            return self.summary.clone();
        }
        if self.ok {
            self.message.clone()
        } else {
            Some(FAILED.to_string())
        }
    }
}

/// 실패 이유 문구 (the /incidents spec card): short wording for screens and alerts; the detail
/// stays on the check record. Anything not listed reads FAILED.
pub const REFUSED: &str = "연결 거부";
pub const NOT_FOUND: &str = "주소를 찾을 수 없음";
pub const CERT_EXPIRED: &str = "인증서 만료";
pub const CERT_NAME: &str = "인증서 주소 불일치";
pub const CERT_UNTRUSTED: &str = "믿을 수 없는 인증서";
pub const NO_ANSWER: &str = "응답 없음";
pub const NO_RECORDS: &str = "레코드 없음";
pub const DIFFERENT: &str = "값이 다름";
pub const NO_SIGNAL: &str = "유예 시간이 지나도 신호 없음";
/// The server may not send ICMP (no CAP_NET_RAW, unprivileged ping off): not the target's fault.
pub const PING_DENIED: &str = "Ping 권한 없음";
pub const FAILED: &str = "접속 실패";

pub fn timed_out(seconds: i32) -> String {
    format!("시간 초과 {seconds}초")
}

/// Names a failure from its error chain: refused connection, failed name lookup or a
/// certificate problem (rustls wording, which the io::Error wrapper carries in its text).
fn classify(err: &(dyn std::error::Error + 'static)) -> Option<&'static str> {
    let mut cur: Option<&(dyn std::error::Error + 'static)> = Some(err);
    while let Some(e) = cur {
        if let Some(io) = e.downcast_ref::<std::io::Error>()
            && io.kind() == std::io::ErrorKind::ConnectionRefused
        {
            return Some(REFUSED);
        }
        if let Some(found) = classify_text(&e.to_string()) {
            return Some(found);
        }
        cur = e.source();
    }
    None
}

fn classify_text(text: &str) -> Option<&'static str> {
    if text.contains("dns error") || text.contains("failed to lookup address") {
        return Some(NOT_FOUND);
    }
    if !text.contains("invalid peer certificate") {
        return None;
    }
    // webpki says "certificate expired: …"; the macOS platform verifier says
    // "Other(OtherError(\"… certificate is expired: -67818\"))".
    let lower = text.to_lowercase();
    Some(if lower.contains("expired") {
        CERT_EXPIRED
    } else if lower.contains("not valid for name") || text.contains("NotValidForName") {
        CERT_NAME
    } else {
        CERT_UNTRUSTED
    })
}

/// Message stored on check_result rows created by a batch-job push.
pub const HEARTBEAT_RECEIVED: &str = "신호를 받았습니다";
/// Message stored on check_result rows created by a push with status=down.
pub const HEARTBEAT_FAILED: &str = "실패 신호를 받았습니다";
/// 실패 이유 문구 of a job that reported its own failure (status=down; 명세 18:12732). Not
/// "알림": that word is kept for sending alerts.
pub const JOB_FAILED: &str = "실패 신호 받음";

/// 실패 이유 문구: the key file is not the one the token was stored with.
const HEADERS_LOST: &str = "저장한 토큰을 읽지 못함";

/// Everything a check needs, independent of the DB row (also built from unsaved input for "지금 시험").
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CheckSpec {
    pub kind: MonitorKind,
    pub target: Option<String>,
    pub port: Option<i32>,
    pub interval_seconds: i32,
    pub timeout_seconds: i32,
    pub http_method: Option<HttpMethod>,
    pub accepted_status_codes: Option<String>,
    pub max_redirects: Option<i32>,
    /// In the clear. Err: stored with another key.
    pub request_headers: Result<Option<Value>, Unreadable>,
    pub request_body: Option<String>,
    pub ignore_tls_errors: bool,
    pub keyword: Option<String>,
    pub keyword_rule: Option<KeywordRule>,
    pub keyword_case_sensitive: bool,
    pub json_path: Option<String>,
    pub json_expected: Option<String>,
    pub json_operator: Option<JsonOperator>,
    pub dns_record_type: Option<DnsRecordType>,
    pub dns_resolver: Option<String>,
    pub dns_expected: Option<String>,
    pub ping_count: Option<i32>,
    pub created_at: DateTime<Utc>,
}

impl From<&monitor::Model> for CheckSpec {
    fn from(m: &monitor::Model) -> Self {
        Self {
            kind: m.kind.clone(),
            target: m.target.clone(),
            port: m.port,
            interval_seconds: m.interval_seconds,
            timeout_seconds: m.timeout_seconds,
            http_method: m.http_method.clone(),
            accepted_status_codes: m.accepted_status_codes.clone(),
            max_redirects: m.max_redirects,
            request_headers: headers::open(m.request_headers.as_ref()),
            request_body: m.request_body.clone(),
            ignore_tls_errors: m.ignore_tls_errors,
            keyword: m.keyword.clone(),
            keyword_rule: m
                .keyword
                .as_ref()
                .map(|_| KeywordRule::from_absent(m.keyword_absent)),
            keyword_case_sensitive: m.keyword_case_sensitive == Some(true),
            json_path: m.json_path.clone(),
            json_expected: m.json_expected.clone(),
            json_operator: JsonOperator::parse(m.json_operator.as_deref()),
            dns_record_type: m.dns_record_type.clone(),
            dns_resolver: m.dns_resolver.clone(),
            dns_expected: m.dns_expected.clone(),
            ping_count: m.ping_count,
            created_at: m.created_at.with_timezone(&Utc),
        }
    }
}

const USER_AGENT: &str = concat!("Devup24/", env!("CARGO_PKG_VERSION"));
const DEFAULT_ACCEPTED: &str = "200-299";
const DEFAULT_MAX_REDIRECTS: u32 = 10;

/// Reuses HTTP clients per (ignore_tls_errors, max_redirects) pair.
#[derive(Default)]
pub struct Checker {
    clients: Mutex<HashMap<(bool, u32), reqwest::Client>>,
}

impl Checker {
    pub async fn run(&self, m: &CheckSpec, last_heartbeat: Option<DateTime<Utc>>) -> Outcome {
        let timeout = Duration::from_secs(u64::try_from(m.timeout_seconds.max(1)).unwrap_or(30));
        if cfg!(feature = "demo") && m.kind != MonitorKind::Heartbeat {
            return canned(m);
        }
        match m.kind {
            MonitorKind::Http | MonitorKind::Json => self.http(m, timeout).await,
            MonitorKind::Port => port(m, timeout).await,
            MonitorKind::Dns => dns(m, timeout).await,
            MonitorKind::Ping => ping(m, timeout).await,
            MonitorKind::Heartbeat => heartbeat(m, last_heartbeat, Utc::now()),
        }
    }

    fn client(&self, ignore_tls: bool, max_redirects: u32) -> Result<reqwest::Client, String> {
        let mut cache = self
            .clients
            .lock()
            .map_err(|_| "HTTP client cache is poisoned".to_string())?;
        if let Some(c) = cache.get(&(ignore_tls, max_redirects)) {
            return Ok(c.clone());
        }
        let policy = if max_redirects == 0 {
            reqwest::redirect::Policy::none()
        } else {
            reqwest::redirect::Policy::limited(max_redirects as usize)
        };
        let client = reqwest::Client::builder()
            .user_agent(USER_AGENT)
            .danger_accept_invalid_certs(ignore_tls)
            .redirect(policy)
            .tls_info(true)
            .build()
            .map_err(|e| format!("HTTP client error: {e}"))?;
        cache.insert((ignore_tls, max_redirects), client.clone());
        Ok(client)
    }

    async fn http(&self, m: &CheckSpec, timeout: Duration) -> Outcome {
        let Some(url) = m.target.as_deref().filter(|u| !u.is_empty()) else {
            return Outcome::fail("주소가 없습니다");
        };
        let accepted = match parse_accepted(
            m.accepted_status_codes
                .as_deref()
                .unwrap_or(DEFAULT_ACCEPTED),
        ) {
            Ok(a) => a,
            Err(e) => return Outcome::fail(e),
        };
        let max_redirects = m
            .max_redirects
            .and_then(|n| u32::try_from(n).ok())
            .unwrap_or(DEFAULT_MAX_REDIRECTS);
        let client = match self.client(m.ignore_tls_errors, max_redirects) {
            Ok(c) => c,
            Err(e) => return Outcome::fail(e),
        };
        let method = match m.http_method.as_ref().unwrap_or(&HttpMethod::Get) {
            HttpMethod::Get => reqwest::Method::GET,
            HttpMethod::Post => reqwest::Method::POST,
            HttpMethod::Put => reqwest::Method::PUT,
            HttpMethod::Patch => reqwest::Method::PATCH,
            HttpMethod::Delete => reqwest::Method::DELETE,
            HttpMethod::Head => reqwest::Method::HEAD,
        };
        let Ok(headers) = &m.request_headers else {
            return Outcome::fail_as(
                HEADERS_LOST,
                "열쇠 파일(secret.key)이 바뀌어 저장한 토큰을 읽지 못했습니다. 감시를 수정해 다시 넣어 주세요",
            );
        };
        let mut req = client.request(method, url).timeout(timeout);
        if let Some(Value::Object(headers)) = headers {
            for (k, v) in headers {
                if let Some(v) = v.as_str() {
                    req = req.header(k.as_str(), v);
                }
            }
        }
        if let Some(body) = &m.request_body {
            req = req.body(body.clone());
        }

        let started = Instant::now();
        let resp = match req.send().await {
            Ok(r) => r,
            Err(e) => return describe_reqwest_error(&e, m.timeout_seconds),
        };
        let latency = elapsed_ms(started);
        let status = resp.status().as_u16();
        let peer = resp
            .extensions()
            .get::<reqwest::tls::TlsInfo>()
            .and_then(|info| info.peer_certificate())
            .map(<[u8]>::to_vec);
        let cert_expires_at = peer.as_deref().and_then(cert_not_after);
        let cert_issuer = peer.as_deref().and_then(cert_issuer);

        let base = Outcome {
            ok: false,
            latency_ms: Some(latency),
            status_code: Some(i32::from(status)),
            message: None,
            summary: None,
            cert_expires_at,
            cert_issuer,
            ..Outcome::default()
        };
        if let Some(done) = judge_code(m, &accepted, status, &base) {
            return done;
        }
        let json = m.kind == MonitorKind::Json;
        let (body, cut) = match read_body(resp, if json { JSON_BYTES } else { READ_BYTES }).await {
            Ok(read) => read,
            Err(e) => {
                return Outcome {
                    message: Some(format!("응답 본문을 읽지 못했습니다: {e}")),
                    ..base
                };
            }
        };
        if cut && json {
            // Not '응답이 JSON이 아닙니다': the API is fine, its answer is too long.
            return Outcome {
                body: Some(body_for_screen(&body)),
                ..Outcome {
                    message: Some(JSON_TOO_LONG.to_string()),
                    summary: Some(JSON_TOO_LONG.to_string()),
                    ..base
                }
            };
        }
        let judged = judge_body(m, &body, base);
        if cut { only_first_part(judged) } else { judged }
    }
}

/// The start of the body as text, and whether there was more: the rest is neither kept in memory
/// nor waited for, so watching a page that turns out to be a huge file costs no more than `limit`.
async fn read_body(mut resp: reqwest::Response, limit: usize) -> reqwest::Result<(String, bool)> {
    let kind = resp.headers().get(CONTENT_TYPE).cloned();
    let mut bytes = Vec::new();
    let mut cut = false;
    while let Some(chunk) = resp.chunk().await? {
        let room = limit - bytes.len();
        cut = chunk.len() > room;
        bytes.extend_from_slice(&chunk[..chunk.len().min(room)]);
        if cut {
            break;
        }
    }
    // Back into an answer, for the reading of its charset (EUC-KR pages).
    let mut read = vespera::axum::http::Response::new(bytes);
    if let Some(kind) = kind {
        read.headers_mut().insert(CONTENT_TYPE, kind);
    }
    Ok((reqwest::Response::from(read).text().await?, cut))
}

/// Says on the check record that the verdict is about the first 1MB (명세 49:47871).
fn only_first_part(o: Outcome) -> Outcome {
    let noted = |text: Option<String>| text.map(|t| format!("{t} · 본문 앞 1MB만 검사"));
    Outcome {
        message: noted(o.message),
        summary: noted(o.summary),
        ..o
    }
}

/// The text a web monitor looks for, if any.
fn keyword_of(m: &CheckSpec) -> Option<&str> {
    m.keyword
        .as_deref()
        .filter(|k| !k.is_empty() && m.kind == MonitorKind::Http)
}

/// The outcome when the status code settles it: not an accepted one, or nothing to read in the
/// body. None: the body decides.
fn judge_code(
    m: &CheckSpec,
    accepted: &[std::ops::RangeInclusive<u16>],
    status: u16,
    base: &Outcome,
) -> Option<Outcome> {
    let text = format!("응답 코드 {status}");
    if !accepted.iter().any(|r| r.contains(&status)) {
        return Some(Outcome {
            summary: Some(text.clone()),
            message: Some(text),
            ..base.clone()
        });
    }
    (m.kind != MonitorKind::Json && keyword_of(m).is_none()).then(|| Outcome {
        ok: true,
        message: Some(text),
        ..base.clone()
    })
}

/// The keyword's or the JSON value's verdict on an accepted answer.
fn judge_body(m: &CheckSpec, body: &str, base: Outcome) -> Outcome {
    let (verdict, observed) = match keyword_of(m) {
        Some(k) => (
            keyword_verdict(
                body,
                k,
                m.keyword_rule.as_ref().unwrap_or(&KeywordRule::Present),
                m.keyword_case_sensitive,
            ),
            None,
        ),
        None => json_verdict(
            body,
            m.json_path.as_deref(),
            m.json_operator.as_ref().unwrap_or(&JsonOperator::Eq),
            m.json_expected.as_deref(),
        ),
    };
    let base = Outcome {
        observed: observed.into_iter().collect(),
        body: (m.kind == MonitorKind::Json).then(|| body_for_screen(body)),
        ..base
    };
    // Keyword and JSON verdicts are already short (‘로그인’ 글자를 찾지 못했습니다,
    // 실제 값 degraded (기대 none)), so the failure text doubles as the summary.
    match verdict {
        Ok(text) => Outcome {
            ok: true,
            message: Some(text),
            ..base
        },
        Err(text) => Outcome {
            summary: Some(text.clone()),
            message: Some(text),
            received: Some(first_part(body)),
            ..base
        },
    }
}

/// What every web and JSON target of the 체험판 answers.
const CANNED_PAGE: &str = "<h1>데브파이브 쇼핑</h1><p>장바구니</p>";
const CANNED_JSON: &str = r#"{"status":"ok"}"#;

/// The 체험판's check (--features demo): nothing is sent. The target answers the same thing
/// every time and the usual rules judge it, so a wrong keyword or expected value still fails.
fn canned(m: &CheckSpec) -> Outcome {
    let ms = |latency: i32| Outcome {
        latency_ms: Some(latency),
        ..Outcome::default()
    };
    match m.kind {
        MonitorKind::Http | MonitorKind::Json => {
            let accepted = match parse_accepted(
                m.accepted_status_codes
                    .as_deref()
                    .unwrap_or(DEFAULT_ACCEPTED),
            ) {
                Ok(a) => a,
                Err(e) => return Outcome::fail(e),
            };
            let secure = m.target.as_deref().is_some_and(|t| t.starts_with("https"));
            let base = Outcome {
                status_code: Some(200),
                cert_expires_at: secure.then(|| Utc::now() + chrono::Duration::days(64)),
                cert_issuer: secure.then(|| "Let's Encrypt".to_string()),
                ..ms(184)
            };
            judge_code(m, &accepted, 200, &base).unwrap_or_else(|| {
                let body = if m.kind == MonitorKind::Json {
                    CANNED_JSON
                } else {
                    CANNED_PAGE
                };
                judge_body(m, body, base)
            })
        }
        MonitorKind::Port => Outcome {
            ok: true,
            message: Some(format!("{} 포트 열림", m.port.unwrap_or_default())),
            ..ms(48)
        },
        MonitorKind::Ping => {
            let sent = m.ping_count.unwrap_or(1).clamp(1, 5);
            let rtts = vec![Duration::from_millis(31); usize::try_from(sent).unwrap_or(1)];
            ping_outcome(&rtts, sent, None)
        }
        MonitorKind::Dns => {
            let answer = match m.dns_record_type.as_ref().unwrap_or(&DnsRecordType::A) {
                DnsRecordType::A => "93.184.215.14",
                DnsRecordType::Aaaa => "2606:2800:21f:cb07:6820:80da:af6b:8b2c",
                DnsRecordType::Cname => "www.example.com.",
                DnsRecordType::Mx => "10 mail.example.com.",
                DnsRecordType::Ns => "ns1.example.com.",
                DnsRecordType::Txt => "v=spf1 -all",
            };
            dns_outcome(m, vec![answer.to_string()], Some(27))
        }
        // Judged by the signals it received, which needs no network.
        MonitorKind::Heartbeat => heartbeat(m, None, Utc::now()),
    }
}

fn elapsed_ms(started: Instant) -> i32 {
    i32::try_from(started.elapsed().as_millis()).unwrap_or(i32::MAX)
}

fn describe_reqwest_error(e: &reqwest::Error, timeout_seconds: i32) -> Outcome {
    if e.is_timeout() {
        return Outcome::fail_as(timed_out(timeout_seconds), "시간 제한 안에 응답이 없습니다");
    }
    if e.is_redirect() {
        return Outcome::fail("리디렉션 횟수를 넘었습니다");
    }
    // The innermost source names the real cause (refused, DNS, certificate, ...).
    let mut cause: &dyn std::error::Error = e;
    while let Some(next) = cause.source() {
        cause = next;
    }
    let detail = if e.is_connect() {
        format!("접속하지 못했습니다: {cause}")
    } else {
        format!("요청 실패: {cause}")
    };
    match classify(e) {
        Some(summary) => Outcome::fail_as(summary, detail),
        None => Outcome::fail(detail),
    }
}

/// "Let's Encrypt": the issuer's organization, else its common name.
fn cert_issuer(der: &[u8]) -> Option<String> {
    let (_, cert) = x509_parser::parse_x509_certificate(der).ok()?;
    let issuer = cert.issuer();
    issuer
        .iter_organization()
        .chain(issuer.iter_common_name())
        .find_map(|a| a.as_str().ok())
        .map(str::to_string)
}

fn cert_not_after(der: &[u8]) -> Option<DateTime<Utc>> {
    let (_, cert) = x509_parser::parse_x509_certificate(der).ok()?;
    DateTime::<Utc>::from_timestamp(cert.validity().not_after.timestamp(), 0)
}

/// Parses "200-299,301" into inclusive ranges.
pub fn parse_accepted(spec: &str) -> Result<Vec<std::ops::RangeInclusive<u16>>, String> {
    let mut out = Vec::new();
    for part in spec.split(',').map(str::trim).filter(|p| !p.is_empty()) {
        // "200~299" as the form shows it, or "200-299".
        let (lo, hi) = match part.split_once(['-', '~']) {
            Some((a, b)) => (a.trim(), b.trim()),
            None => (part, part),
        };
        let lo: u16 = lo
            .parse()
            .map_err(|_| format!("허용 응답 코드 형식이 틀렸습니다: {part}"))?;
        let hi: u16 = hi
            .parse()
            .map_err(|_| format!("허용 응답 코드 형식이 틀렸습니다: {part}"))?;
        if !(100..=599).contains(&lo) || !(100..=599).contains(&hi) || lo > hi {
            return Err(format!("허용 응답 코드 범위가 틀렸습니다: {part}"));
        }
        out.push(lo..=hi);
    }
    if out.is_empty() {
        return Err("허용 응답 코드가 비어 있습니다".to_string());
    }
    Ok(out)
}

/// SCR-05-2-2 응답 글자 확인: healthy when the text is present (or absent, by rule).
pub fn keyword_verdict(
    body: &str,
    keyword: &str,
    rule: &KeywordRule,
    case_sensitive: bool,
) -> Result<String, String> {
    let found = if case_sensitive {
        body.contains(keyword)
    } else {
        body.to_lowercase().contains(&keyword.to_lowercase())
    };
    // Copy follows the design rule: no particle after user text, curly quotes.
    let found_msg = format!("‘{keyword}’ 글자를 찾았습니다");
    let missing_msg = format!("‘{keyword}’ 글자를 찾지 못했습니다");
    match (rule, found) {
        (KeywordRule::Present, true) => Ok(found_msg),
        (KeywordRule::Present, false) => Err(missing_msg),
        (KeywordRule::Absent, false) => Ok(missing_msg),
        (KeywordRule::Absent, true) => Err(found_msg),
    }
}

/// How much of a JSON value is kept with a check: `items` as a whole may be megabytes, and is there
/// with every check (유진 12/23 03:06).
const VALUE_KEPT: usize = 1000;

/// A JSON value for the 확인 기록 and the 실패 이유. It is compared whole.
fn kept(value: &str) -> String {
    match value.char_indices().nth(VALUE_KEPT) {
        Some((end, _)) => format!("{}…", &value[..end]),
        None => value.to_string(),
    }
}

/// Evaluates a small JSON path ($.a.b[0].c) and compares it with the expected text (05-3
/// 비교 방법). Returns the verdict, Ok(message) when the check passes, and the value found, both
/// with no more of the value than is kept.
pub fn json_verdict(
    body: &str,
    path: Option<&str>,
    operator: &JsonOperator,
    expected: Option<&str>,
) -> (Result<String, String>, Option<String>) {
    let Ok(root) = serde_json::from_str::<Value>(body) else {
        return (Err("응답이 JSON이 아닙니다".to_string()), None);
    };
    let Some(path) = path.map(str::trim).filter(|p| !p.is_empty()) else {
        return (Ok("JSON 응답 확인".to_string()), None);
    };
    let Some(value) = json_path(&root, path) else {
        return (Err(format!("{path} 값이 없습니다")), None);
    };
    let actual = match value {
        Value::String(s) => s.clone(),
        other => other.to_string(),
    };
    let verdict = match expected.map(str::trim).filter(|e| !e.is_empty()) {
        Some(exp) => json_compare(&actual, operator, exp),
        None => Ok(()),
    };
    let actual = kept(&actual);
    (verdict.map(|()| format!("{path} = {actual}")), Some(actual))
}

/// Compares the value found with 기대값. The failure text is the 실패 이유 shown on screens:
/// 실제 값 degraded (기대 none), with the rule after 기대 for the other comparisons.
pub fn json_compare(actual: &str, operator: &JsonOperator, expected: &str) -> Result<(), String> {
    let (passes, rule) = match operator {
        JsonOperator::Eq => (actual == expected, String::new()),
        JsonOperator::Ne => (actual != expected, " 아님".to_string()),
        JsonOperator::Contains => (actual.contains(expected), " 포함".to_string()),
        JsonOperator::Gt | JsonOperator::Lt => {
            let (Ok(a), Ok(e)) = (actual.parse::<f64>(), expected.parse::<f64>()) else {
                return Err(format!("실제 값 {} (숫자가 아님)", kept(actual)));
            };
            if *operator == JsonOperator::Gt {
                (a > e, " 초과".to_string())
            } else {
                (a < e, " 미만".to_string())
            }
        }
    };
    if passes {
        Ok(())
    } else {
        Err(format!("실제 값 {} (기대 {expected}{rule})", kept(actual)))
    }
}

pub fn json_path<'a>(root: &'a Value, path: &str) -> Option<&'a Value> {
    let path = path.strip_prefix('$').unwrap_or(path);
    let mut cur = root;
    for segment in path.split('.').filter(|s| !s.is_empty()) {
        let (key, mut rest) = match segment.find('[') {
            Some(i) => (&segment[..i], &segment[i..]),
            None => (segment, ""),
        };
        if !key.is_empty() {
            // "items.0.name" (screen hint) and "items[0].name" both index arrays.
            cur = match (cur, key.parse::<usize>()) {
                (Value::Array(items), Ok(i)) => items.get(i)?,
                _ => cur.get(key)?,
            };
        }
        while let Some(stripped) = rest.strip_prefix('[') {
            let end = stripped.find(']')?;
            let idx: usize = stripped[..end].trim().parse().ok()?;
            cur = cur.get(idx)?;
            rest = &stripped[end + 1..];
        }
        if !rest.is_empty() {
            return None;
        }
    }
    Some(cur)
}

async fn resolve(host: &str, port: u16) -> Result<SocketAddr, String> {
    let mut addrs = tokio::net::lookup_host((host, port))
        .await
        .map_err(|e| format!("주소를 찾지 못했습니다: {e}"))?;
    addrs
        .next()
        .ok_or_else(|| "주소를 찾지 못했습니다".to_string())
}

async fn port(m: &CheckSpec, timeout: Duration) -> Outcome {
    let Some(host) = m.target.as_deref().filter(|h| !h.is_empty()) else {
        return Outcome::fail("호스트가 없습니다");
    };
    let Some(port) = m.port.and_then(|p| u16::try_from(p).ok()) else {
        return Outcome::fail("포트가 없습니다");
    };
    let started = Instant::now();
    let addr = match tokio::time::timeout(timeout, resolve(host, port)).await {
        Ok(Ok(a)) => a,
        Ok(Err(e)) => return Outcome::fail_as(NOT_FOUND, e),
        Err(_) => {
            return Outcome::fail_as(
                timed_out(m.timeout_seconds),
                "시간 제한 안에 주소를 찾지 못했습니다",
            );
        }
    };
    match tokio::time::timeout(timeout, tokio::net::TcpStream::connect(addr)).await {
        Ok(Ok(_)) => Outcome {
            ok: true,
            latency_ms: Some(elapsed_ms(started)),
            message: Some(format!("{port} 포트 열림")),
            ..Outcome::default()
        },
        Ok(Err(e)) => {
            let detail = format!("{port} 포트에 접속하지 못했습니다: {e}");
            match classify(&e) {
                Some(summary) => Outcome::fail_as(summary, detail),
                None => Outcome::fail(detail),
            }
        }
        Err(_) => Outcome::fail_as(
            timed_out(m.timeout_seconds),
            "시간 제한 안에 접속하지 못했습니다",
        ),
    }
}

async fn ping(m: &CheckSpec, timeout: Duration) -> Outcome {
    let Some(host) = m.target.as_deref().filter(|h| !h.is_empty()) else {
        return Outcome::fail("호스트가 없습니다");
    };
    let ip: IpAddr = match host.parse() {
        Ok(ip) => ip,
        Err(_) => match tokio::time::timeout(timeout, resolve(host, 0)).await {
            Ok(Ok(a)) => a.ip(),
            Ok(Err(e)) => return Outcome::fail_as(NOT_FOUND, e),
            Err(_) => {
                return Outcome::fail_as(
                    timed_out(m.timeout_seconds),
                    "시간 제한 안에 주소를 찾지 못했습니다",
                );
            }
        },
    };
    let sent = m.ping_count.unwrap_or(1).clamp(1, 5);
    let deadline = Instant::now() + timeout;
    let payload = [0u8; 56];
    let mut rtts = Vec::new();
    let mut last_error = None;
    for _ in 0..sent {
        let left = deadline.saturating_duration_since(Instant::now());
        if left.is_zero() {
            break;
        }
        match tokio::time::timeout(left, surge_ping::ping(ip, &payload)).await {
            Ok(Ok((_, rtt))) => rtts.push(rtt),
            Ok(Err(e)) => last_error = Some(e.to_string()),
            Err(_) => break,
        }
    }
    ping_outcome(&rtts, sent, last_error)
}

/// 05-5-3: any reply passes; the latency is the replies' average and the line reads 응답 1/1.
pub fn ping_outcome(rtts: &[Duration], sent: i32, last_error: Option<String>) -> Outcome {
    let replies = Some((i32::try_from(rtts.len()).unwrap_or(sent), sent));
    if rtts.is_empty() {
        let denied = last_error.as_deref().is_some_and(permission_denied);
        let detail = match last_error {
            Some(e) => format!("Ping 실패: {e}"),
            None => "시간 제한 안에 Ping 응답이 없습니다".to_string(),
        };
        return Outcome {
            replies,
            ..Outcome::fail_as(if denied { PING_DENIED } else { NO_ANSWER }, detail)
        };
    }
    let total: Duration = rtts.iter().sum();
    let average = total / u32::try_from(rtts.len()).unwrap_or(1);
    Outcome {
        ok: true,
        latency_ms: Some(i32::try_from(average.as_millis()).unwrap_or(i32::MAX)),
        message: Some(format!("Ping 응답 {}/{sent}", rtts.len())),
        replies,
        ..Outcome::default()
    }
}

/// EPERM / EACCES from opening the ICMP socket, in the words the OS uses.
fn permission_denied(error: &str) -> bool {
    let e = error.to_ascii_lowercase();
    e.contains("permission denied") || e.contains("operation not permitted")
}

/// Whether this server can send Ping at all (05 감시 종류 고르기 greys Ping out otherwise):
/// surge-ping tries an unprivileged ICMP socket, then a raw one.
pub fn ping_available() -> bool {
    cfg!(feature = "demo") || surge_ping::Client::new(&surge_ping::Config::default()).is_ok()
}

async fn dns(m: &CheckSpec, timeout: Duration) -> Outcome {
    use hickory_resolver::proto::rr::RecordType;

    let Some(name) = m.target.as_deref().filter(|h| !h.is_empty()) else {
        return Outcome::fail("도메인이 없습니다");
    };
    let record_type = match m.dns_record_type.as_ref().unwrap_or(&DnsRecordType::A) {
        DnsRecordType::A => RecordType::A,
        DnsRecordType::Aaaa => RecordType::AAAA,
        DnsRecordType::Cname => RecordType::CNAME,
        DnsRecordType::Mx => RecordType::MX,
        DnsRecordType::Ns => RecordType::NS,
        DnsRecordType::Txt => RecordType::TXT,
    };
    let resolver = match build_resolver(m.dns_resolver.as_deref(), timeout) {
        Ok(r) => r,
        Err(e) => return Outcome::fail(e),
    };
    let started = Instant::now();
    let answers: Vec<String> =
        match tokio::time::timeout(timeout, resolver.lookup(name, record_type)).await {
            Ok(Ok(lookup)) => lookup
                .answers()
                .iter()
                .map(|r| r.data.to_string())
                .collect(),
            Ok(Err(e)) => {
                let detail = format!("DNS 조회 실패: {e}");
                return if e.is_no_records_found() || e.is_nx_domain() {
                    Outcome::fail_as(NO_RECORDS, detail)
                } else {
                    Outcome::fail(detail)
                };
            }
            Err(_) => {
                return Outcome::fail_as(
                    timed_out(m.timeout_seconds),
                    "시간 제한 안에 DNS 응답이 없습니다",
                );
            }
        };
    dns_outcome(m, answers, Some(elapsed_ms(started)))
}

fn dns_outcome(m: &CheckSpec, answers: Vec<String>, latency: Option<i32>) -> Outcome {
    let kind = m.dns_record_type.as_ref().unwrap_or(&DnsRecordType::A);
    match dns_verdict(kind, &answers, m.dns_expected.as_deref()) {
        Ok(msg) => Outcome {
            ok: true,
            latency_ms: latency,
            message: Some(msg),
            observed: answers,
            ..Outcome::default()
        },
        Err((summary, detail)) => Outcome {
            ok: false,
            latency_ms: latency,
            message: Some(detail),
            summary: Some(summary),
            observed: answers,
            ..Outcome::default()
        },
    }
}

pub fn build_resolver(
    custom: Option<&str>,
    timeout: Duration,
) -> Result<hickory_resolver::TokioResolver, String> {
    use hickory_resolver::config::{NameServerConfig, ResolverConfig};
    use hickory_resolver::net::runtime::TokioRuntimeProvider;

    let mut builder = match custom.map(str::trim).filter(|s| !s.is_empty()) {
        Some(server) => {
            let ip: IpAddr = server
                .parse()
                .map_err(|_| format!("DNS 서버 주소가 틀렸습니다: {server}"))?;
            hickory_resolver::Resolver::builder_with_config(
                ResolverConfig::from_name_servers(vec![NameServerConfig::udp_and_tcp(ip)]),
                TokioRuntimeProvider::default(),
            )
        }
        None => hickory_resolver::Resolver::builder_tokio()
            .map_err(|e| format!("시스템 DNS 설정을 읽지 못했습니다: {e}"))?,
    };
    builder.options_mut().timeout = timeout;
    builder.options_mut().attempts = 1;
    builder
        .build()
        .map_err(|e| format!("DNS 조회기를 만들지 못했습니다: {e}"))
}

/// Whether an answer is the value expected (FR-014). As a whole: 203.0.113.10 is not
/// 203.0.113.1. A mail server may go without its priority, and a TXT value, which is long, may be
/// a part of it. Case and the dot at the end say nothing.
fn is_expected(kind: &DnsRecordType, answer: &str, want: &str) -> bool {
    let plain = |v: &str| {
        let words: Vec<&str> = v.split_whitespace().collect();
        words.join(" ").trim_end_matches('.').to_lowercase()
    };
    let (answer, want) = (plain(answer), plain(want));
    match kind {
        // An IPv6 address is written in more than one way.
        DnsRecordType::A | DnsRecordType::Aaaa => match (answer.parse(), want.parse()) {
            (Ok::<IpAddr, _>(answer), Ok::<IpAddr, _>(want)) => answer == want,
            _ => answer == want,
        },
        DnsRecordType::Cname | DnsRecordType::Ns => answer == want,
        DnsRecordType::Mx => {
            answer == want || answer.split_once(' ').is_some_and(|(_, host)| host == want)
        }
        DnsRecordType::Txt => answer.contains(&want),
    }
}

/// Ok(answers) or Err((실패 이유 문구, detail)).
pub fn dns_verdict(
    kind: &DnsRecordType,
    answers: &[String],
    expected: Option<&str>,
) -> Result<String, (String, String)> {
    if answers.is_empty() {
        return Err((
            NO_RECORDS.to_string(),
            "DNS 응답에 레코드가 없습니다".to_string(),
        ));
    }
    let joined = answers.join(", ");
    // 기대값 (05-5): several values are separated by commas, and every one must be answered.
    let mut wanted = expected
        .unwrap_or_default()
        .split(',')
        .map(str::trim)
        .filter(|e| !e.is_empty());
    if wanted.all(|want| answers.iter().any(|a| is_expected(kind, a, want))) {
        Ok(joined)
    } else {
        let exp = expected.unwrap_or_default().trim();
        // What came is in the reason too: it says what to correct (유진 12/23).
        Err((
            format!("{DIFFERENT} · 실제 {joined}"),
            format!("기대 {exp}, 실제 {joined}"),
        ))
    }
}

/// A batch job must call its push URL at least once per interval (+ timeout as grace).
pub fn heartbeat(m: &CheckSpec, last: Option<DateTime<Utc>>, now: DateTime<Utc>) -> Outcome {
    let window = chrono::Duration::seconds(
        i64::from(m.interval_seconds.max(1)) + i64::from(m.timeout_seconds.max(0)),
    );
    match last {
        Some(at) if now - at <= window => Outcome {
            ok: true,
            message: Some("최근 신호가 정상입니다".to_string()),
            ..Outcome::default()
        },
        Some(at) => Outcome::fail_as(
            NO_SIGNAL,
            format!(
                "마지막 신호 뒤 {}분 동안 신호가 없습니다",
                (now - at).num_minutes()
            ),
        ),
        None => {
            let since_created = now - m.created_at;
            if since_created <= window {
                Outcome {
                    ok: true,
                    message: Some("첫 신호를 기다립니다".to_string()),
                    ..Outcome::default()
                }
            } else {
                Outcome::fail_as(NO_SIGNAL, "신호를 한 번도 받지 못했습니다")
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn accepted_codes_parse_ranges_and_singles() {
        let a = parse_accepted("200-299, 301").unwrap();
        assert!(a.iter().any(|r| r.contains(&204)));
        assert!(a.iter().any(|r| r.contains(&301)));
        assert!(!a.iter().any(|r| r.contains(&302)));
        // The form writes a range as 200~299 (SCR-05-2).
        let b = parse_accepted("200~299").unwrap();
        assert!(b.iter().any(|r| r.contains(&299)));
    }

    #[test]
    fn accepted_codes_reject_garbage() {
        assert!(parse_accepted("").is_err());
        assert!(parse_accepted("abc").is_err());
        assert!(parse_accepted("300-200").is_err());
        assert!(parse_accepted("99").is_err());
        assert!(parse_accepted("200-700").is_err());
    }

    #[test]
    fn json_path_walks_objects_and_arrays() {
        let v = json!({"data": {"items": [{"ok": true}, {"ok": false}]}, "status": "up"});
        assert_eq!(json_path(&v, "$.status"), Some(&json!("up")));
        assert_eq!(json_path(&v, "data.items[1].ok"), Some(&json!(false)));
        assert_eq!(json_path(&v, "$.data.items[5]"), None);
        assert_eq!(json_path(&v, "$.missing"), None);
        assert_eq!(json_path(&v, "$"), Some(&v));
        assert_eq!(json_path(&v, "data.items.0.ok"), Some(&json!(true)));
        assert_eq!(json_path(&v, "data.items.9.ok"), None);
    }

    #[test]
    fn keyword_rules_and_case() {
        let body = "<h1>Welcome to DevFive</h1>";
        assert!(keyword_verdict(body, "devfive", &KeywordRule::Present, false).is_ok());
        assert!(keyword_verdict(body, "devfive", &KeywordRule::Present, true).is_err());
        assert!(keyword_verdict(body, "DevFive", &KeywordRule::Present, true).is_ok());
        assert!(keyword_verdict(body, "error", &KeywordRule::Absent, false).is_ok());
        assert!(keyword_verdict(body, "welcome", &KeywordRule::Absent, false).is_err());
        assert_eq!(
            keyword_verdict("점검 중입니다", "점검", &KeywordRule::Absent, false),
            Err("‘점검’ 글자를 찾았습니다".to_string())
        );
        assert_eq!(
            keyword_verdict("ok", "로그인", &KeywordRule::Present, false),
            Err("‘로그인’ 글자를 찾지 못했습니다".to_string())
        );
    }

    #[test]
    fn json_verdict_compares_text_forms() {
        let body = r#"{"status":"up","count":3,"ok":true}"#;
        let eq = |path, exp| json_verdict(body, Some(path), &JsonOperator::Eq, exp).0;
        assert!(eq("$.status", Some("up")).is_ok());
        assert!(eq("$.count", Some("3")).is_ok());
        assert!(eq("$.ok", Some("true")).is_ok());
        assert_eq!(
            eq("$.status", Some("down")),
            Err("실제 값 up (기대 down)".to_string())
        );
        assert!(eq("$.nope", None).is_err());
        assert!(
            json_verdict("<html>", Some("$.status"), &JsonOperator::Eq, None)
                .0
                .is_err()
        );
        assert!(json_verdict(body, None, &JsonOperator::Eq, None).0.is_ok());
        // The value found comes back for the 지금 시험 line (05-3).
        assert_eq!(
            json_verdict(body, Some("status"), &JsonOperator::Eq, Some("down")).1,
            Some("up".to_string())
        );
        assert_eq!(
            json_verdict(body, Some("nope"), &JsonOperator::Eq, None).1,
            None
        );
    }

    /// `items` as a whole: 1,000 letters of it are kept, and all of it is compared.
    #[rstest::rstest]
    #[case::just(1000, false)]
    #[case::longer(1001, true)]
    fn a_long_json_value_is_kept_in_part(#[case] letters: usize, #[case] cut: bool) {
        let value = "가".repeat(letters);
        let body = serde_json::json!({ "items": value }).to_string();
        let shown = if cut {
            format!("{}…", "가".repeat(1000))
        } else {
            value.clone()
        };
        let verdict = |operator: JsonOperator, expected: Option<&str>| {
            json_verdict(&body, Some("items"), &operator, expected)
        };
        let found = Some(shown.clone());
        assert_eq!(
            verdict(JsonOperator::Eq, None),
            (Ok(format!("items = {shown}")), found.clone())
        );
        assert_eq!(
            verdict(JsonOperator::Eq, Some(value.as_str())),
            (Ok(format!("items = {shown}")), found.clone())
        );
        assert_eq!(
            verdict(JsonOperator::Eq, Some("나")),
            (Err(format!("실제 값 {shown} (기대 나)")), found.clone())
        );
        assert_eq!(
            verdict(JsonOperator::Gt, Some("1")),
            (Err(format!("실제 값 {shown} (숫자가 아님)")), found)
        );
    }

    #[rstest::rstest]
    #[case::same(&["a"], &["A"], None)]
    #[case::another_order(&["a", "b"], &["b", "a"], None)]
    #[case::one_of_two(&["a", "b"], &["a", "c"], Some("b → c"))]
    #[case::all(&["a", "b"], &["c", "d"], Some("a, b → c, d"))]
    #[case::one_more(&["a"], &["a", "b"], Some("없음 → b"))]
    #[case::one_less(&["a", "b"], &["a"], Some("b → 없음"))]
    fn dns_change_has_only_what_changed(
        #[case] before: &[&str],
        #[case] now: &[&str],
        #[case] told: Option<&str>,
    ) {
        let all = |v: &[&str]| v.iter().map(|v| (*v).to_string()).collect::<Vec<_>>();
        assert_eq!(dns_change(&all(before), &all(now)).as_deref(), told);
    }

    #[rstest::rstest]
    #[case::ok(true, "b", Some("a → b"), "b")]
    #[case::not_as_expected(false, "값이 다름 · 실제 b", Some("a → b"), "값이 다름")]
    #[case::still_not(false, "값이 다름 · 실제 b", None, "값이 다름 · 실제 b")]
    fn a_change_says_the_new_value_itself(
        #[case] ok: bool,
        #[case] text: &str,
        #[case] change: Option<&str>,
        #[case] told: &str,
    ) {
        assert_eq!(beside_change(text.to_string(), ok, change), told);
    }

    #[rstest::rstest]
    #[case::short("\n <h1>점검 중</h1>\n", "<h1>점검 중</h1>".to_string())]
    #[case::just("가".repeat(200).leak(), "가".repeat(200))]
    #[case::long("가".repeat(201).leak(), format!("{}…", "가".repeat(200)))]
    #[case::nul("a\0b", "ab".to_string())]
    #[case::empty("", String::new())]
    fn first_part_is_200_characters(#[case] body: &str, #[case] kept: String) {
        assert_eq!(first_part(body), kept);
    }

    /// Only when the page was read and was not as expected (FR-010).
    #[rstest::rstest]
    #[case::found("로그인", 200, None)]
    #[case::not_found("로그아웃", 200, Some("<h1>로그인</h1>"))]
    #[case::another_code("로그인", 500, None)]
    #[tokio::test]
    async fn a_page_without_the_text_is_kept(
        #[case] keyword: &str,
        #[case] status: u16,
        #[case] kept: Option<&str>,
    ) {
        let m = CheckSpec {
            keyword: Some(keyword.to_string()),
            ..spec(MonitorKind::Http, "http://example.com", None, 5)
        };
        let accepted = parse_accepted(DEFAULT_ACCEPTED).unwrap();
        let base = Outcome::default();
        let judged = judge_code(&m, &accepted, status, &base)
            .unwrap_or_else(|| judge_body(&m, "<h1>로그인</h1>", base));
        assert_eq!(judged.received.as_deref(), kept);
    }

    #[test]
    fn body_for_screen_cuts_on_a_character() {
        assert_eq!(body_for_screen(r#"{"a":1}"#), r#"{"a":1}"#);
        let long = "가".repeat(BODY_BYTES);
        let cut = body_for_screen(&long);
        assert!(cut.len() <= BODY_BYTES && cut.len() > BODY_BYTES - 3);
        assert!(cut.chars().all(|c| c == '가'));
    }

    #[test]
    fn json_operator_round_trips_through_its_stored_text() {
        for op in [
            JsonOperator::Eq,
            JsonOperator::Ne,
            JsonOperator::Contains,
            JsonOperator::Gt,
            JsonOperator::Lt,
        ] {
            assert_eq!(JsonOperator::parse(Some(op.as_str())), Some(op));
        }
        assert_eq!(JsonOperator::parse(Some("between")), None);
        assert_eq!(JsonOperator::parse(None), None);
    }

    #[test]
    fn json_compare_follows_the_chosen_rule() {
        assert!(json_compare("up", &JsonOperator::Ne, "down").is_ok());
        assert_eq!(
            json_compare("up", &JsonOperator::Ne, "up"),
            Err("실제 값 up (기대 up 아님)".to_string())
        );
        assert!(json_compare("all good", &JsonOperator::Contains, "good").is_ok());
        assert_eq!(
            json_compare("bad", &JsonOperator::Contains, "good"),
            Err("실제 값 bad (기대 good 포함)".to_string())
        );
        assert!(json_compare("10", &JsonOperator::Gt, "3").is_ok());
        assert_eq!(
            json_compare("2", &JsonOperator::Gt, "3"),
            Err("실제 값 2 (기대 3 초과)".to_string())
        );
        assert!(json_compare("2.5", &JsonOperator::Lt, "3").is_ok());
        assert_eq!(
            json_compare("4", &JsonOperator::Lt, "3"),
            Err("실제 값 4 (기대 3 미만)".to_string())
        );
        assert_eq!(
            json_compare("up", &JsonOperator::Lt, "3"),
            Err("실제 값 up (숫자가 아님)".to_string())
        );
    }

    #[test]
    fn ping_passes_on_any_reply_and_counts_them() {
        let ok = ping_outcome(
            &[Duration::from_millis(2), Duration::from_millis(4)],
            3,
            Some("timeout".into()),
        );
        assert!(ok.ok);
        assert_eq!(ok.replies, Some((2, 3)));
        assert_eq!(ok.latency_ms, Some(3));
        assert_eq!(ok.message.as_deref(), Some("Ping 응답 2/3"));
        let none = ping_outcome(&[], 2, None);
        assert!(!none.ok);
        assert_eq!(none.replies, Some((0, 2)));
        assert_eq!(none.headline().as_deref(), Some(NO_ANSWER));
        let refused = ping_outcome(&[], 1, Some("permission denied".into()));
        assert_eq!(
            refused.message.as_deref(),
            Some("Ping 실패: permission denied")
        );
        // Not the target's fault: said as such, the OS words kept on the record.
        assert_eq!(refused.headline().as_deref(), Some(PING_DENIED));
        let eperm = ping_outcome(&[], 1, Some("Operation not permitted (os error 1)".into()));
        assert_eq!(eperm.headline().as_deref(), Some(PING_DENIED));
        let other = ping_outcome(&[], 1, Some("Network is unreachable (os error 51)".into()));
        assert_eq!(other.headline().as_deref(), Some(NO_ANSWER));
    }

    #[rstest::rstest]
    #[case::the_same(DnsRecordType::A, "203.0.113.1", "203.0.113.1", true)]
    #[case::longer(DnsRecordType::A, "203.0.113.10", "203.0.113.1", false)]
    #[case::a_part(DnsRecordType::A, "203.0.113.10", "113.10", false)]
    #[case::ipv6_in_full(DnsRecordType::Aaaa, "2001:db8::1", "2001:0DB8:0:0:0:0:0:1", true)]
    #[case::ipv6_longer(DnsRecordType::Aaaa, "2001:db8::10", "2001:db8::1", false)]
    #[case::case_and_dot(DnsRecordType::Cname, "Shop.Example.com.", "shop.example.com", true)]
    #[case::end_of_a_name(DnsRecordType::Cname, "d1.cloudfront.net.", "cloudfront.net", false)]
    #[case::name_server(DnsRecordType::Ns, "ns1.example.com.", "ns1.example.com.", true)]
    #[case::another_server(DnsRecordType::Ns, "ns1.example.com.", "s1.example.com", false)]
    #[case::mail_server(DnsRecordType::Mx, "10 mail.example.com.", "mail.example.com", true)]
    #[case::with_priority(
        DnsRecordType::Mx,
        "10 mail.example.com.",
        "10  mail.example.com",
        true
    )]
    #[case::another_priority(
        DnsRecordType::Mx,
        "10 mail.example.com.",
        "20 mail.example.com",
        false
    )]
    #[case::end_of_a_server(DnsRecordType::Mx, "10 mail.example.com.", "example.com", false)]
    #[case::a_part_of_a_text(
        DnsRecordType::Txt,
        "v=spf1 include:_spf.example.com ~all",
        "include:_spf.example.com",
        true
    )]
    #[case::another_text(DnsRecordType::Txt, "v=spf1 -all", "include:_spf.example.com", false)]
    fn an_answer_is_compared_as_its_record_is(
        #[case] kind: DnsRecordType,
        #[case] answer: &str,
        #[case] want: &str,
        #[case] ok: bool,
    ) {
        let verdict = dns_verdict(&kind, &[answer.to_string()], Some(want));
        assert_eq!(verdict.is_ok(), ok, "{verdict:?}");
    }

    #[rstest::rstest]
    #[case::nothing_expected(None, true)]
    #[case::only_commas(Some(" , "), true)]
    #[case::one_of_them(Some("5.6.7.8"), true)]
    #[case::in_any_order(Some("5.6.7.8, 1.2.3.4"), true)]
    #[case::not_all(Some("1.2.3.4, 9.9.9.9"), false)]
    fn every_value_expected_must_be_answered(#[case] expected: Option<&str>, #[case] ok: bool) {
        let both = ["1.2.3.4".to_string(), "5.6.7.8".to_string()];
        let verdict = dns_verdict(&DnsRecordType::A, &both, expected);
        assert_eq!(verdict.is_ok(), ok, "{verdict:?}");
    }

    fn spec(kind: MonitorKind, target: &str, port: Option<i32>, timeout_seconds: i32) -> CheckSpec {
        CheckSpec {
            kind,
            target: Some(target.to_string()),
            port,
            interval_seconds: 60,
            timeout_seconds,
            http_method: None,
            accepted_status_codes: None,
            max_redirects: None,
            request_headers: Ok(None),
            request_body: None,
            ignore_tls_errors: false,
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
            created_at: Utc::now(),
        }
    }

    #[test]
    fn certificate_and_lookup_errors_have_names() {
        let expired = "invalid peer certificate: certificate expired: verification time 1797800000 (UNIX), but certificate is not valid after 1797000000 (800000 seconds ago)";
        assert_eq!(classify_text(expired), Some(CERT_EXPIRED));
        assert_eq!(
            classify_text("invalid peer certificate: Expired"),
            Some(CERT_EXPIRED)
        );
        assert_eq!(
            classify_text(
                "invalid peer certificate: certificate not valid for name \"wrong.host.badssl.com\"; certificate is only valid for *.badssl.com"
            ),
            Some(CERT_NAME)
        );
        assert_eq!(
            classify_text("invalid peer certificate: NotValidForName"),
            Some(CERT_NAME)
        );
        assert_eq!(
            classify_text("invalid peer certificate: UnknownIssuer"),
            Some(CERT_UNTRUSTED)
        );
        assert_eq!(
            classify_text("invalid peer certificate: BadSignature"),
            Some(CERT_UNTRUSTED)
        );
        assert_eq!(
            classify_text("dns error: failed to lookup address information"),
            Some(NOT_FOUND)
        );
        assert_eq!(classify_text("connection reset by peer"), None);
        let mac = "invalid peer certificate: Other(OtherError(\"“*.badssl.com” certificate is expired: -67818\"))";
        let untrusted = "invalid peer certificate: Other(OtherError(\"“*.badssl.com” certificate is not trusted: -67843\"))";
        assert_eq!(classify_text(untrusted), Some(CERT_UNTRUSTED));
        assert_eq!(classify_text(mac), Some(CERT_EXPIRED));
        // The rustls text arrives wrapped in an io::Error inside the reqwest chain.
        let wrapped = std::io::Error::new(std::io::ErrorKind::InvalidData, expired);
        assert_eq!(classify(&wrapped), Some(CERT_EXPIRED));
        let refused = std::io::Error::from(std::io::ErrorKind::ConnectionRefused);
        assert_eq!(classify(&refused), Some(REFUSED));
    }

    #[test]
    fn json_and_dns_failures_use_the_listed_wording() {
        let body = r#"{"status":"degraded"}"#;
        assert_eq!(
            json_verdict(body, Some("$.status"), &JsonOperator::Eq, Some("none")).0,
            Err("실제 값 degraded (기대 none)".to_string())
        );
        assert_eq!(
            dns_verdict(&DnsRecordType::A, &[], None),
            Err((
                "레코드 없음".to_string(),
                "DNS 응답에 레코드가 없습니다".to_string()
            ))
        );
        assert_eq!(
            dns_verdict(
                &DnsRecordType::A,
                &["10.0.0.1".to_string(), "10.0.0.3".to_string()],
                Some("10.0.0.2")
            ),
            Err((
                "값이 다름 · 실제 10.0.0.1, 10.0.0.3".to_string(),
                "기대 10.0.0.2, 실제 10.0.0.1, 10.0.0.3".to_string()
            ))
        );
    }

    #[test]
    fn missing_batch_signals_share_one_wording() {
        let mut s = spec(MonitorKind::Heartbeat, "", None, 60);
        s.interval_seconds = 300;
        let now = Utc::now();
        s.created_at = now - chrono::Duration::hours(1);
        let never = heartbeat(&s, None, now);
        assert_eq!(never.headline(), Some(NO_SIGNAL.to_string()));
        assert_eq!(
            never.message.as_deref(),
            Some("신호를 한 번도 받지 못했습니다")
        );
        let late = heartbeat(&s, Some(now - chrono::Duration::minutes(10)), now);
        assert_eq!(late.headline(), Some(NO_SIGNAL.to_string()));
        assert_eq!(
            late.message.as_deref(),
            Some("마지막 신호 뒤 10분 동안 신호가 없습니다")
        );
        assert!(heartbeat(&s, Some(now - chrono::Duration::minutes(2)), now).ok);
    }

    /// A local port with nothing listening on it.
    fn closed_port() -> u16 {
        let l = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        l.local_addr().unwrap().port()
    }

    #[test]
    fn headline_prefers_the_summary() {
        assert_eq!(
            Outcome::fail_as(REFUSED, "접속하지 못했습니다: Connection refused").headline(),
            Some(REFUSED.to_string())
        );
        assert_eq!(
            Outcome::fail("요청 실패: unexpected EOF").headline(),
            Some(FAILED.to_string())
        );
        let ok = Outcome {
            ok: true,
            message: Some("응답 코드 200".to_string()),
            ..Outcome::default()
        };
        assert_eq!(ok.headline(), Some("응답 코드 200".to_string()));
        assert_eq!(
            Outcome {
                ok: true,
                ..Outcome::default()
            }
            .headline(),
            None
        );
        assert_eq!(timed_out(30), "시간 초과 30초");
    }

    #[tokio::test]
    async fn refused_http_is_named_and_keeps_the_detail() {
        let port = closed_port();
        let url = format!("http://127.0.0.1:{port}/");
        let o = Checker::default()
            .run(&spec(MonitorKind::Http, &url, None, 5), None)
            .await;
        assert!(!o.ok);
        assert_eq!(o.summary.as_deref(), Some(REFUSED));
        assert!(o.message.unwrap().starts_with("접속하지 못했습니다: "));
    }

    #[tokio::test]
    async fn silent_server_is_a_timeout_with_the_limit() {
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let url = format!("http://{}/", listener.local_addr().unwrap());
        // Accept and hold connections without answering.
        let hold = tokio::spawn(async move {
            let mut open = Vec::new();
            while let Ok((socket, _)) = listener.accept().await {
                open.push(socket);
            }
        });
        let o = Checker::default()
            .run(&spec(MonitorKind::Http, &url, None, 1), None)
            .await;
        hold.abort();
        assert_eq!(o.summary.as_deref(), Some("시간 초과 1초"));
        assert_eq!(o.message.as_deref(), Some("시간 제한 안에 응답이 없습니다"));
    }

    /// A web server that answers every request with `body` as `kind`. With `endless` the body
    /// goes on in zeros and never ends.
    async fn serve(kind: &'static str, body: Vec<u8>, endless: bool) -> String {
        use tokio::io::{AsyncReadExt, AsyncWriteExt};
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let url = format!("http://{}/", listener.local_addr().unwrap());
        tokio::spawn(async move {
            while let Ok((mut socket, _)) = listener.accept().await {
                let body = body.clone();
                tokio::spawn(async move {
                    let _ = socket.read(&mut [0; 4096]).await;
                    let head = format!(
                        "HTTP/1.1 200 OK\r\ncontent-type: {kind}\r\nconnection: close\r\n\r\n"
                    );
                    let mut sent = socket.write_all(head.as_bytes()).await;
                    if sent.is_ok() {
                        sent = socket.write_all(&body).await;
                    }
                    while endless && sent.is_ok() {
                        sent = socket.write_all(&[b'0'; 65_536]).await;
                    }
                });
            }
        });
        url
    }

    /// `before` bytes, the word, `after` bytes.
    fn page(before: usize, after: usize) -> Vec<u8> {
        let word = "로그인".as_bytes();
        [&vec![b'.'; before], word, &vec![b'.'; after]].concat()
    }

    const UTF8: &str = "text/html; charset=utf-8";
    const FOUND: &str = "‘로그인’ 글자를 찾았습니다";
    const MISSING: &str = "‘로그인’ 글자를 찾지 못했습니다";
    const PART: &str = " · 본문 앞 1MB만 검사";

    #[rstest::rstest]
    #[case::small(UTF8, page(10, 10), false, true, FOUND, "")]
    #[case::ends_at_1mb(UTF8, page(READ_BYTES - 9, 0), false, true, FOUND, "")]
    #[case::found_in_the_first_part(UTF8, page(10, READ_BYTES), false, true, FOUND, PART)]
    #[case::beyond_the_first_part(UTF8, page(READ_BYTES, 10), false, false, MISSING, PART)]
    #[case::never_ends(UTF8, page(10, 0), true, true, FOUND, PART)]
    // 로그인 in EUC-KR.
    #[case::euc_kr("text/html; charset=euc-kr", vec![0xB7, 0xCE, 0xB1, 0xD7, 0xC0, 0xCE], false, true, FOUND, "")]
    #[tokio::test]
    async fn a_keyword_is_looked_for_in_the_first_1mb(
        #[case] kind: &'static str,
        #[case] body: Vec<u8>,
        #[case] endless: bool,
        #[case] ok: bool,
        #[case] verdict: &str,
        #[case] part: &str,
    ) {
        let url = serve(kind, body, endless).await;
        let mut s = spec(MonitorKind::Http, &url, None, 10);
        s.keyword = Some("로그인".to_string());
        s.keyword_rule = Some(KeywordRule::Present);
        let o = Checker::default().run(&s, None).await;
        assert_eq!((o.ok, o.message), (ok, Some(format!("{verdict}{part}"))));
        // What alerts and 장애 이력 say of a failure.
        assert_eq!(o.summary, (!ok).then(|| format!("{verdict}{part}")));
    }

    /// {"status":"up","pad":"…"} of `size` bytes.
    fn answer(size: usize) -> Vec<u8> {
        let (head, tail) = (r#"{"status":"up","pad":""#, r#""}"#);
        let pad = ".".repeat(size - head.len() - tail.len());
        format!("{head}{pad}{tail}").into_bytes()
    }

    #[rstest::rstest]
    #[case::small(answer(100), false, Ok("$.status = up"))]
    #[case::over_1mb(answer(2 * READ_BYTES), false, Ok("$.status = up"))]
    #[case::just_5mb(answer(JSON_BYTES), false, Ok("$.status = up"))]
    #[case::over_5mb(answer(JSON_BYTES + 1), false, Err(JSON_TOO_LONG))]
    #[case::never_ends(answer(100), true, Err(JSON_TOO_LONG))]
    #[case::not_json(b"<html>".to_vec(), false, Err("응답이 JSON이 아닙니다"))]
    #[tokio::test]
    async fn a_json_value_is_read_from_up_to_5mb(
        #[case] body: Vec<u8>,
        #[case] endless: bool,
        #[case] verdict: Result<&str, &str>,
    ) {
        let url = serve("application/json", body, endless).await;
        let mut s = spec(MonitorKind::Json, &url, None, 10);
        s.json_path = Some("$.status".to_string());
        s.json_expected = Some("up".to_string());
        let o = Checker::default().run(&s, None).await;
        let said = o.message.as_deref().unwrap();
        assert_eq!(if o.ok { Ok(said) } else { Err(said) }, verdict);
        assert_eq!(o.summary.as_deref(), verdict.err());
        assert!(o.body.unwrap().len() <= BODY_BYTES, "for [응답 보기]");
    }

    #[tokio::test]
    async fn unknown_host_is_not_found() {
        // .invalid never resolves (RFC 6761).
        let o = Checker::default()
            .run(
                &spec(MonitorKind::Http, "http://devup24-check.invalid/", None, 10),
                None,
            )
            .await;
        assert_eq!(o.summary.as_deref(), Some(NOT_FOUND));
        let o = Checker::default()
            .run(
                &spec(MonitorKind::Port, "devup24-check.invalid", Some(443), 10),
                None,
            )
            .await;
        assert_eq!(o.summary.as_deref(), Some(NOT_FOUND));
        assert!(o.message.unwrap().starts_with("주소를 찾지 못했습니다"));
    }

    #[tokio::test]
    async fn refused_port_is_named() {
        let port = closed_port();
        let o = Checker::default()
            .run(
                &spec(MonitorKind::Port, "127.0.0.1", Some(i32::from(port)), 5),
                None,
            )
            .await;
        assert_eq!(o.summary.as_deref(), Some(REFUSED));
        assert!(
            o.message
                .unwrap()
                .starts_with(&format!("{port} 포트에 접속하지 못했습니다: "))
        );
    }
}
