//! 네이버웍스 (FR-026, IF-011): a bot writes into a 메시지방. A webhook address of its own, as Slack and
//! 잔디 have, is only in the Japanese LINE WORKS, so this signs in as the app's service account
//! (developers.worksmobile.com/kr/docs/auth-jwt), looks for the 메시지방 and writes.

use std::collections::HashMap;
use std::sync::{Arc, Mutex, PoisonError};
use std::time::{Duration, Instant};

use aws_lc_rs::rand::SystemRandom;
use aws_lc_rs::signature::{RSA_PKCS1_SHA256, RsaKeyPair};
use base64::Engine;
use base64::engine::general_purpose::{STANDARD, URL_SAFE_NO_PAD};
use chrono::Utc;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use vespera::Schema;

use super::{Text, not_sent};
use crate::auth::sha256_hex;
use crate::services::secrets::{self, Secret, Unreadable};

/// What the app, its bot and the 메시지방 are, in the clear.
#[derive(Clone)]
pub struct Account {
    pub client_id: String,
    pub client_secret: String,
    pub service_account: String,
    pub bot_id: String,
    pub channel_id: String,
    /// The .key file: PKCS#8 in PEM.
    pub private_key: String,
}

/// Where a send stopped, in the order they are taken (07-4-2).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub enum Step {
    Token,
    Channel,
    Message,
}

impl Step {
    const ALL: [Self; 3] = [Self::Token, Self::Channel, Self::Message];

    pub const fn label(self) -> &'static str {
        match self {
            Self::Token => "토큰 받기",
            Self::Channel => "채널 찾기",
            Self::Message => "메시지 보내기",
        }
    }
}

const NAME: &str = "네이버웍스";
pub const NOT_OFFERED: &str = "지원하지 않는 알림 채널입니다";

/// Not until it has sent to a real 메시지방 (유진 12/23): the screens do not show it, and neither the
/// API nor a 설정 파일 makes one. All of it stays, with its tests.
#[cfg(not(test))]
pub const fn offered() -> bool {
    false
}
#[cfg(test)]
pub fn offered() -> bool {
    testing::OFFERED.get()
}

pub const LOST: &str = "저장한 네이버웍스 인증 값을 읽지 못했습니다";
/// They came in a 설정 파일 without them.
pub const EMPTY: &str = "네이버웍스 인증 값이 비어 있습니다";

/// The step a recorded error names: '네이버웍스 채널 찾기: 응답 코드 404 (CHANNEL_NOT_EXIST)'.
pub fn stopped_at(error: &str) -> Option<Step> {
    let rest = error.strip_prefix(NAME)?.trim_start();
    Step::ALL.into_iter().find(|s| rest.starts_with(s.label()))
}

/// Nothing was answered: the server's own way out, not what was typed.
pub fn out_of_reach(error: &str) -> bool {
    stopped_at(error).is_some() && error.contains("발송 실패: ")
}

/// Why it stopped: what the service answered, or that it was not reached.
struct Stopped {
    code: Option<u16>,
    why: String,
}

impl Stopped {
    fn at(self, step: Step) -> String {
        format!("{NAME} {}: {}", step.label(), self.why)
    }
}

fn key_pair(pem: &str) -> Option<RsaKeyPair> {
    let body = pem
        .split_once("-----BEGIN PRIVATE KEY-----")?
        .1
        .split_once("-----END PRIVATE KEY-----")?
        .0;
    let text: String = body.split_whitespace().collect();
    RsaKeyPair::from_pkcs8(&STANDARD.decode(text).ok()?).ok()
}

/// Whether this is a key the Developer Console gives. Its name says nothing: a phone may not tell
/// a .key file from others.
pub fn is_private_key(pem: &str) -> bool {
    key_pair(pem).is_some()
}

/// How long the signed request for a token holds; the service takes up to 60 minutes.
const ASSERTION_SECONDS: i64 = 30 * 60;

/// The service account's signed request for a token (RFC 7523).
fn assertion(a: &Account, now: i64) -> Option<String> {
    let part = |v: Value| URL_SAFE_NO_PAD.encode(v.to_string());
    let signed = format!(
        "{}.{}",
        part(json!({ "alg": "RS256", "typ": "JWT" })),
        part(json!({
            "iss": a.client_id,
            "sub": a.service_account,
            "iat": now,
            "exp": now + ASSERTION_SECONDS,
        }))
    );
    let pair = key_pair(&a.private_key)?;
    let mut signature = vec![0; pair.public_modulus_len()];
    pair.sign(
        &RSA_PKCS1_SHA256,
        &SystemRandom::new(),
        signed.as_bytes(),
        &mut signature,
    )
    .ok()?;
    Some(format!("{signed}.{}", URL_SAFE_NO_PAD.encode(signature)))
}

/// The longest a button message and a plain one may be.
const WITH_BUTTONS: usize = 1000;
const PLAIN: usize = 2000;

fn cut(text: &str, most: usize) -> String {
    if text.chars().count() <= most {
        return text.to_string();
    }
    let mut start: String = text.chars().take(most - 1).collect();
    start.push('…');
    start
}

pub fn message(t: &Text) -> Value {
    let mut lines = vec![t.title.clone()];
    lines.extend(t.lines.iter().cloned());
    let text = lines.join("\n");
    if t.links.is_empty() {
        return json!({ "content": { "type": "text", "text": cut(&text, PLAIN) } });
    }
    let actions: Vec<Value> = t
        .links
        .iter()
        .map(|l| json!({ "type": "uri", "label": l.label, "uri": l.url }))
        .collect();
    json!({ "content": {
        "type": "button_template",
        "contentText": cut(&text, WITH_BUTTONS),
        "actions": actions,
    } })
}

#[derive(Clone)]
struct Token {
    value: String,
    until: Instant,
}

#[derive(Deserialize)]
struct Granted {
    access_token: String,
    /// "86400": the service writes the number as text.
    #[serde(default)]
    expires_in: Value,
}

/// Signs in, and keeps the token until it ends: the service asks not to take a new one each time.
#[derive(Clone)]
pub struct NaverWorks {
    http: reqwest::Client,
    auth: String,
    api: String,
    tokens: Arc<Mutex<HashMap<String, Token>>>,
}

/// A token is given up this long before it ends.
const SPARE: Duration = Duration::from_secs(5 * 60);

impl NaverWorks {
    pub fn new(http: reqwest::Client) -> Self {
        // A server standing in for the service, for trying the screens out; not in a release.
        let instead = cfg!(debug_assertions)
            .then(|| std::env::var("DEVUP24_NAVER_WORKS_URL").ok())
            .flatten();
        Self::at(
            http,
            instead.as_deref().unwrap_or("https://auth.worksmobile.com"),
            instead.as_deref().unwrap_or("https://www.worksapis.com"),
        )
    }

    fn at(http: reqwest::Client, auth: &str, api: &str) -> Self {
        Self {
            http,
            auth: auth.to_string(),
            api: api.to_string(),
            tokens: Arc::default(),
        }
    }

    async fn answered(req: reqwest::RequestBuilder) -> Result<reqwest::Response, Stopped> {
        let resp = req.send().await.map_err(|e| Stopped {
            code: None,
            why: not_sent(e),
        })?;
        let status = resp.status();
        if status.is_success() {
            return Ok(resp);
        }
        // {"code": "CHANNEL_NOT_EXIST", …}, or {"error": "invalid_client", …} for a token.
        let body: Value = resp.json().await.unwrap_or_default();
        let word: String = ["code", "error"]
            .iter()
            .find_map(|k| body[k].as_str())
            .unwrap_or_default()
            .chars()
            .take_while(|c| c.is_ascii_alphanumeric() || *c == '_')
            .take(60)
            .collect();
        let code = status.as_u16();
        Err(Stopped {
            code: Some(code),
            why: if word.is_empty() {
                format!("응답 코드 {code}")
            } else {
                format!("응답 코드 {code} ({word})")
            },
        })
    }

    fn tokens(&self) -> std::sync::MutexGuard<'_, HashMap<String, Token>> {
        self.tokens.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// Of the values it was signed with: a changed secret does not go on with the old token.
    fn key(a: &Account) -> String {
        sha256_hex(&format!(
            "{}\n{}\n{}\n{}",
            a.client_id, a.client_secret, a.service_account, a.private_key
        ))
    }

    async fn new_token(&self, a: &Account) -> Result<String, Stopped> {
        let signed = assertion(a, Utc::now().timestamp()).ok_or_else(|| Stopped {
            code: Some(0),
            why: "Private Key로 서명하지 못했습니다".to_string(),
        })?;
        let form = [
            ("assertion", signed.as_str()),
            ("grant_type", "urn:ietf:params:oauth:grant-type:jwt-bearer"),
            ("client_id", &a.client_id),
            ("client_secret", &a.client_secret),
            ("scope", "bot"),
        ];
        let asked = self
            .http
            .post(format!("{}/oauth2/v2.0/token", self.auth))
            .form(&form);
        let granted: Granted = Self::answered(asked)
            .await?
            .json()
            .await
            .map_err(|_| Stopped {
                code: Some(200),
                why: "토큰이 없는 답을 받았습니다".to_string(),
            })?;
        let seconds = granted
            .expires_in
            .as_u64()
            .or_else(|| granted.expires_in.as_str()?.parse().ok())
            .unwrap_or(3600);
        let until = Instant::now() + Duration::from_secs(seconds).saturating_sub(SPARE);
        let mut tokens = self.tokens();
        tokens.retain(|_, t| t.until > Instant::now());
        tokens.insert(
            Self::key(a),
            Token {
                value: granted.access_token.clone(),
                until,
            },
        );
        Ok(granted.access_token)
    }

    fn kept_token(&self, a: &Account) -> Option<String> {
        self.tokens()
            .get(&Self::key(a))
            .filter(|t| t.until > Instant::now())
            .map(|t| t.value.clone())
    }

    fn channel_url(&self, a: &Account) -> String {
        format!(
            "{}/v1.0/bots/{}/channels/{}",
            self.api, a.bot_id, a.channel_id
        )
    }

    async fn write(&self, a: &Account, token: &str, body: &Value) -> Result<(), Stopped> {
        let asked = self
            .http
            .post(format!("{}/messages", self.channel_url(a)))
            .bearer_auth(token)
            .json(body);
        Self::answered(asked).await.map(|_| ())
    }

    /// An alert: with the token there is, once more with a new one when that is no longer taken.
    pub async fn send(&self, a: &Account, text: &Text) -> Result<(), String> {
        let body = message(text);
        if let Some(token) = self.kept_token(a) {
            match self.write(a, &token, &body).await {
                Err(Stopped {
                    code: Some(401), ..
                }) => {}
                done => return done.map_err(|e| e.at(Step::Message)),
            }
        }
        let token = self.new_token(a).await.map_err(|e| e.at(Step::Token))?;
        self.write(a, &token, &body)
            .await
            .map_err(|e| e.at(Step::Message))
    }

    /// [시험 보내기]: every step anew, so that what is typed is what is tried.
    pub async fn try_out(&self, a: &Account, text: &Text) -> Result<(), String> {
        let token = self.new_token(a).await.map_err(|e| e.at(Step::Token))?;
        let look = self.http.get(self.channel_url(a)).bearer_auth(&token);
        Self::answered(look)
            .await
            .map_err(|e| e.at(Step::Channel))?;
        self.write(a, &token, &message(text))
            .await
            .map_err(|e| e.at(Step::Message))
    }
}

/// What of a stored channel is no secret, for its edit window.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct Saved {
    pub client_id: String,
    pub service_account: String,
    pub bot_id: String,
    pub channel_id: String,
}

fn field(config: &Value, name: &str) -> String {
    config[name].as_str().unwrap_or_default().to_string()
}

pub fn saved(config: &Value) -> Saved {
    Saved {
        client_id: field(config, "clientId"),
        service_account: field(config, "serviceAccount"),
        bot_id: field(config, "botId"),
        channel_id: field(config, "channelId"),
    }
}

/// The stored Client Secret and Private Key.
pub fn open_secrets(config: &Value) -> Result<(String, String), Unreadable> {
    Ok((
        secrets::open(Secret::WorksClient, &field(config, "clientSecret"))?,
        secrets::open(Secret::WorksKey, &field(config, "privateKey"))?,
    ))
}

/// Those of the two that do not open were left empty by a 설정 파일.
pub fn left_empty(config: &Value) -> bool {
    let mut closed = [
        (Secret::WorksClient, "clientSecret"),
        (Secret::WorksKey, "privateKey"),
    ]
    .map(|(what, name)| (what, field(config, name)))
    .into_iter()
    .filter(|(what, stored)| secrets::open(*what, stored).is_err())
    .map(|(_, stored)| secrets::is_empty(&stored))
    .peekable();
    closed.peek().is_some() && closed.all(|empty| empty)
}

pub fn account(config: &Value) -> Result<Account, String> {
    let (client_secret, private_key) = open_secrets(config)
        .map_err(|_| if left_empty(config) { EMPTY } else { LOST }.to_string())?;
    let s = saved(config);
    Ok(Account {
        client_id: s.client_id,
        client_secret,
        service_account: s.service_account,
        bot_id: s.bot_id,
        channel_id: s.channel_id,
        private_key,
    })
}

/// The stored form, its secrets sealed.
pub fn config(a: &Account) -> Value {
    json!({
        "clientId": a.client_id,
        "clientSecret": secrets::seal(Secret::WorksClient, &a.client_secret),
        "serviceAccount": a.service_account,
        "botId": a.bot_id,
        "channelId": a.channel_id,
        "privateKey": secrets::seal(Secret::WorksKey, &a.private_key),
    })
}

#[cfg(test)]
pub mod testing {
    use std::cell::Cell;

    use aws_lc_rs::encoding::{AsDer, Pkcs8V1Der};
    use aws_lc_rs::rsa::KeySize;

    use super::*;

    thread_local! {
        pub static OFFERED: Cell<bool> = const { Cell::new(true) };
    }

    /// A .key file as the Developer Console gives it, of no one: none is kept in the repository.
    pub fn key_file() -> String {
        let pair = RsaKeyPair::generate(KeySize::Rsa2048).unwrap();
        let der: Pkcs8V1Der = pair.as_der().unwrap();
        let text = STANDARD.encode(der.as_ref());
        let lines: Vec<&str> = (0..text.len())
            .step_by(64)
            .map(|i| &text[i..(i + 64).min(text.len())])
            .collect();
        format!(
            "-----BEGIN PRIVATE KEY-----\n{}\n-----END PRIVATE KEY-----\n",
            lines.join("\n")
        )
    }
}

#[cfg(test)]
mod tests {
    use std::sync::atomic::{AtomicU16, Ordering};

    use aws_lc_rs::signature::{KeyPair, RSA_PKCS1_2048_8192_SHA256, UnparsedPublicKey};
    use rstest::rstest;
    use vespera::axum::http::StatusCode;
    use vespera::axum::routing::{get, post};
    use vespera::axum::{Json, Router};

    use super::*;
    use crate::notify::Link;

    fn typed(private_key: String) -> Account {
        Account {
            client_id: "Kx3a9QwP7mZ2".to_string(),
            client_secret: "secret".to_string(),
            service_account: "abcd1.serviceaccount@devfive.kr".to_string(),
            bot_id: "2000123".to_string(),
            channel_id: "a1b2c3d4".to_string(),
            private_key,
        }
    }

    fn alert(lines: &[&str], links: Vec<Link>) -> Text {
        Text {
            title: "[장애] 데브파이브 · 홈페이지".to_string(),
            lines: lines.iter().map(|l| (*l).to_string()).collect(),
            links,
            color: "#E5484D",
        }
    }

    #[test]
    fn the_request_for_a_token_is_signed_with_the_key_file() {
        let a = typed(testing::key_file());
        let signed = assertion(&a, 1_700_000_000).unwrap();
        let (said, signature) = signed.rsplit_once('.').unwrap();
        let read = |part: &str| -> Value {
            serde_json::from_slice(&URL_SAFE_NO_PAD.decode(part).unwrap()).unwrap()
        };
        let (head, claims) = said.split_once('.').unwrap();
        assert_eq!(read(head), json!({ "alg": "RS256", "typ": "JWT" }));
        assert_eq!(
            read(claims),
            json!({
                "iss": "Kx3a9QwP7mZ2",
                "sub": "abcd1.serviceaccount@devfive.kr",
                "iat": 1_700_000_000,
                "exp": 1_700_001_800,
            })
        );
        let pair = key_pair(&a.private_key).unwrap();
        UnparsedPublicKey::new(&RSA_PKCS1_2048_8192_SHA256, pair.public_key().as_ref())
            .verify(said.as_bytes(), &URL_SAFE_NO_PAD.decode(signature).unwrap())
            .unwrap();
    }

    #[rstest]
    #[case::nothing("")]
    #[case::another_file("-----BEGIN CERTIFICATE-----\nAAAA\n-----END CERTIFICATE-----")]
    #[case::damaged("-----BEGIN PRIVATE KEY-----\nAAAA\n-----END PRIVATE KEY-----")]
    fn another_file_is_no_key(#[case] file: &str) {
        assert!(!is_private_key(file));
        assert!(is_private_key(&testing::key_file()));
    }

    #[test]
    fn links_are_buttons_and_a_long_text_is_cut() {
        let link = Link {
            label: "상세 보기",
            url: "https://monitor.devfive.kr/incidents/3".to_string(),
        };
        let with = message(&alert(&["가".repeat(1200).as_str()], vec![link]));
        let content = &with["content"];
        assert_eq!(content["type"], "button_template");
        assert_eq!(
            content["actions"],
            json!([{ "type": "uri", "label": "상세 보기", "uri": "https://monitor.devfive.kr/incidents/3" }])
        );
        let text = content["contentText"].as_str().unwrap();
        assert_eq!(text.chars().count(), WITH_BUTTONS);
        assert!(text.ends_with('…'));
        let plain = message(&alert(&["응답 코드 500"], vec![]));
        assert_eq!(
            plain,
            json!({ "content": { "type": "text", "text": "[장애] 데브파이브 · 홈페이지\n응답 코드 500" } })
        );
    }

    /// The service: `stops` answers that step with this code; every call is counted.
    async fn service(stops: Option<(Step, u16)>) -> (NaverWorks, Arc<[AtomicU16; 3]>) {
        let calls: Arc<[AtomicU16; 3]> = Arc::default();
        let answer = move |step: Step, fine: Value, calls: Arc<[AtomicU16; 3]>| {
            let n = calls[step as usize].fetch_add(1, Ordering::SeqCst);
            match stops {
                // A token the service no longer takes: only the first message is refused.
                Some((at, 401)) if at == step && step == Step::Message && n > 0 => {
                    (StatusCode::CREATED, Json(fine))
                }
                Some((at, code)) if at == step => (
                    StatusCode::from_u16(code).unwrap(),
                    Json(json!({ "code": "NOT_THIS", "description": "no" })),
                ),
                _ => (StatusCode::OK, Json(fine)),
            }
        };
        let (a, b, c) = (calls.clone(), calls.clone(), calls.clone());
        let app = Router::new()
            .route(
                "/oauth2/v2.0/token",
                post(move || async move {
                    let fine = json!({ "access_token": "kr1", "expires_in": "86400" });
                    answer(Step::Token, fine, a)
                }),
            )
            .route(
                "/v1.0/bots/2000123/channels/a1b2c3d4",
                get(move || async move { answer(Step::Channel, json!({ "title": "운영방" }), b) }),
            )
            .route(
                "/v1.0/bots/2000123/channels/a1b2c3d4/messages",
                post(move || async move { answer(Step::Message, json!({ "messageId": "1" }), c) }),
            );
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let url = format!("http://{}", listener.local_addr().unwrap());
        tokio::spawn(async move { vespera::axum::serve(listener, app).await });
        (NaverWorks::at(reqwest::Client::new(), &url, &url), calls)
    }

    fn counts(calls: &[AtomicU16; 3]) -> [u16; 3] {
        [0, 1, 2].map(|i| calls[i].load(Ordering::SeqCst))
    }

    #[rstest]
    #[case::fine(None, None, [1, 1, 1])]
    #[case::secret(Some((Step::Token, 401)), Some("네이버웍스 토큰 받기: 응답 코드 401 (NOT_THIS)"), [1, 0, 0])]
    #[case::channel(Some((Step::Channel, 404)), Some("네이버웍스 채널 찾기: 응답 코드 404 (NOT_THIS)"), [1, 1, 0])]
    #[case::message(Some((Step::Message, 403)), Some("네이버웍스 메시지 보내기: 응답 코드 403 (NOT_THIS)"), [1, 1, 1])]
    #[tokio::test]
    async fn a_test_says_where_it_stopped(
        #[case] stops: Option<(Step, u16)>,
        #[case] error: Option<&str>,
        #[case] called: [u16; 3],
    ) {
        let (works, calls) = service(stops).await;
        let a = typed(testing::key_file());
        let result = works.try_out(&a, &alert(&[], vec![])).await;
        assert_eq!(result.err().as_deref(), error);
        assert_eq!(counts(&calls), called);
        assert_eq!(error.and_then(stopped_at), stops.map(|(step, _)| step));
    }

    #[tokio::test]
    async fn alerts_go_on_with_one_token() {
        let (works, calls) = service(None).await;
        let a = typed(testing::key_file());
        for _ in 0..3 {
            works.send(&a, &alert(&[], vec![])).await.unwrap();
        }
        assert_eq!(counts(&calls), [1, 0, 3]);
        // Another secret signs in anew.
        let other = Account {
            client_secret: "changed".to_string(),
            ..a
        };
        works.send(&other, &alert(&[], vec![])).await.unwrap();
        assert_eq!(counts(&calls), [2, 0, 4]);
    }

    #[tokio::test]
    async fn a_token_no_longer_taken_is_replaced_once() {
        let (works, calls) = service(Some((Step::Message, 401))).await;
        let a = typed(testing::key_file());
        works.new_token(&a).await.ok().unwrap();
        works.send(&a, &alert(&[], vec![])).await.unwrap();
        assert_eq!(counts(&calls), [2, 0, 2]);
    }

    #[tokio::test]
    async fn out_of_reach_is_said_so() {
        let works = NaverWorks::at(
            reqwest::Client::new(),
            "http://127.0.0.1:9",
            "http://127.0.0.1:9",
        );
        let a = typed(testing::key_file());
        let error = works.try_out(&a, &alert(&[], vec![])).await.unwrap_err();
        assert!(error.starts_with("네이버웍스 토큰 받기: "), "{error}");
        assert!(!error.contains("응답 코드"), "{error}");
    }

    #[test]
    fn what_is_stored_shows_no_secret() {
        let a = typed(testing::key_file());
        let stored = config(&a);
        let text = stored.to_string();
        assert!(!text.contains(&a.client_secret) && !text.contains("PRIVATE KEY"));
        let back = account(&stored).unwrap();
        assert_eq!(back.private_key, a.private_key);
        assert_eq!(saved(&stored).bot_id, "2000123");
        let mut other = stored.clone();
        other["clientSecret"] = json!("enc:v1:AAAA");
        assert_eq!(account(&other).err().as_deref(), Some(LOST));
    }
}
