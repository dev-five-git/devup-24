//! Password hashing, opaque session tokens and the request guard for /api routes.

use argon2::Argon2;
use argon2::password_hash::phc::PasswordHash;
use argon2::password_hash::{PasswordHasher, PasswordVerifier};
use chrono::{Duration, Utc};
use sea_orm::{
    ActiveModelTrait, ColumnTrait, DatabaseConnection, EntityTrait, PaginatorTrait, QueryFilter,
    Set,
};
use serde_json::json;
use sha2::{Digest, Sha256};
use vespera::axum::extract::{DefaultBodyLimit, Request, State};
use vespera::axum::http::{HeaderMap, HeaderValue, header};
use vespera::axum::middleware::Next;
use vespera::axum::response::{IntoResponse, Response};

use crate::error::ApiError;
use crate::models::{admin_session, admin_user, app_setting};
use crate::services::config_file;
use crate::utils::AppState;
use crate::v1::ByKey;

pub const SESSION_COOKIE: &str = "devup24_session";
/// A login that waits for its 2단계 인증 number (/login/2fa).
pub const CHALLENGE_COOKIE: &str = "devup24_2fa";
/// 비밀번호를 맞힌 뒤 5분 안에 인증 번호를 넣어야 한다 (FR-005).
pub const CHALLENGE_MINUTES: i64 = 5;
/// "로그인 유지 (7일)" (SCR-02).
pub const REMEMBER_DAYS: i64 = 7;
/// Without "로그인 유지" the cookie ends with the browser; the server stops it after this.
pub const BROWSER_SESSION_HOURS: i64 = 24;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SessionLength {
    Remembered,
    Browser,
}

impl SessionLength {
    pub fn duration(self) -> Duration {
        match self {
            Self::Remembered => Duration::days(REMEMBER_DAYS),
            Self::Browser => Duration::hours(BROWSER_SESSION_HOURS),
        }
    }

    fn max_age(self) -> Option<i64> {
        match self {
            Self::Remembered => Some(REMEMBER_DAYS * 24 * 3600),
            Self::Browser => None,
        }
    }
}
pub const MAX_FAILED_ATTEMPTS: i32 = 5;
pub const LOCK_MINUTES: i64 = 15;
pub const SETUP_KEY: &str = "setup";

/// Paths under /api that work without a session.
const PUBLIC_PATHS: [&str; 5] = [
    "/api/health",
    "/api/setup",
    "/api/auth/login",
    "/api/public/",
    "/api/push/",
];

#[derive(Debug, Clone)]
pub struct CurrentAdmin {
    pub id: i32,
    pub username: String,
    /// The admin_session row of this request.
    pub session_id: i32,
}

impl CurrentAdmin {
    /// A program with an API 키 (v1.rs): its name, and no account.
    pub fn key(name: String) -> Self {
        Self {
            id: 0,
            username: name,
            session_id: 0,
        }
    }

    /// What an event says of who changed it.
    pub fn changed(&self) -> String {
        let by = if self.id == 0 {
            "API 키로 바꿈"
        } else {
            "바꾼 사람"
        };
        format!("{by}: {}", self.username)
    }
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

pub fn random_token() -> String {
    let mut buf = [0u8; 32];
    getrandom::fill(&mut buf).expect("OS random source available");
    hex(&buf)
}

/// Eight digits, shown once in the server log for first-run setup (SCR-01).
pub fn random_setup_code() -> String {
    let mut buf = [0u8; 8];
    getrandom::fill(&mut buf).expect("OS random source available");
    buf.iter().map(|b| char::from(b'0' + b % 10)).collect()
}

pub fn sha256_hex(input: &str) -> String {
    hex(&Sha256::digest(input.as_bytes()))
}

pub fn hash_password(password: &str) -> Result<String, ApiError> {
    Argon2::default()
        .hash_password(password.as_bytes())
        .map(|h| h.to_string())
        .map_err(ApiError::internal)
}

pub fn verify_password(password: &str, phc: &str) -> bool {
    PasswordHash::new(phc)
        .map(|parsed| {
            Argon2::default()
                .verify_password(password.as_bytes(), &parsed)
                .is_ok()
        })
        .unwrap_or(false)
}

/// A hash from a 설정 파일: one that this server would have made itself, or not much dearer. Whoever tries
/// a password makes the server work as hard as the hash says.
pub fn usable_hash(phc: &str) -> bool {
    PasswordHash::new(phc).is_ok_and(|hash| {
        hash.algorithm.as_str() == "argon2id"
            && argon2::Params::try_from(&hash)
                .is_ok_and(|p| p.m_cost() <= 65_536 && p.t_cost() <= 10 && p.p_cost() <= 4)
    })
}

pub const MIN_PASSWORD_CHARS: usize = 10;

/// SCR-01 rule, shared by setup and password change: 10+ characters and not the username.
pub fn check_password_policy(username: &str, password: &str) -> Result<(), ApiError> {
    if password.chars().count() < MIN_PASSWORD_CHARS {
        return Err(ApiError::invalid("비밀번호는 10자 이상이어야 합니다"));
    }
    if password.trim().eq_ignore_ascii_case(username.trim()) {
        return Err(ApiError::invalid("비밀번호는 아이디와 달라야 합니다"));
    }
    Ok(())
}

pub fn needs_auth(path: &str) -> bool {
    let public = PUBLIC_PATHS.iter().any(|p| {
        if p.ends_with('/') {
            path.starts_with(p)
        } else {
            path == *p
                || path
                    .strip_prefix(p)
                    .is_some_and(|rest| rest.starts_with('/'))
        }
    });
    path.starts_with("/api/") && !public
}

pub fn session_token(headers: &HeaderMap) -> Option<String> {
    cookie_token(headers, SESSION_COOKIE)
}

/// The 64-character token in the cookie of this name.
pub fn cookie_token(headers: &HeaderMap, name: &str) -> Option<String> {
    cookie_value(headers, name).filter(|v| v.len() == 64)
}

pub fn cookie_value(headers: &HeaderMap, name: &str) -> Option<String> {
    headers
        .get_all(header::COOKIE)
        .iter()
        .filter_map(|v| v.to_str().ok())
        .flat_map(|v| v.split(';'))
        .filter_map(|pair| pair.trim().split_once('='))
        .find(|(k, _)| *k == name)
        .map(|(_, v)| v.to_string())
}

/// A cookie only this server reads; without `max_age` it ends with the browser.
pub fn cookie(name: &str, token: &str, max_age: Option<i64>, secure: bool) -> HeaderValue {
    let secure = if secure { "; Secure" } else { "" };
    let max_age = max_age
        .map(|s| format!("; Max-Age={s}"))
        .unwrap_or_default();
    let value = format!("{name}={token}; Path=/; HttpOnly; SameSite=Lax{max_age}{secure}");
    HeaderValue::from_str(&value).expect("cookie is ASCII")
}

pub fn session_cookie(token: &str, secure: bool, length: SessionLength) -> HeaderValue {
    cookie(SESSION_COOKIE, token, length.max_age(), secure)
}

pub fn clear_cookie(secure: bool) -> HeaderValue {
    cookie(SESSION_COOKIE, "", Some(0), secure)
}

pub fn challenge_cookie(token: &str, secure: bool) -> HeaderValue {
    cookie(
        CHALLENGE_COOKIE,
        token,
        Some(CHALLENGE_MINUTES * 60),
        secure,
    )
}

pub fn clear_challenge_cookie(secure: bool) -> HeaderValue {
    cookie(CHALLENGE_COOKIE, "", Some(0), secure)
}

/// Creates a session row and returns the raw token for the cookie.
pub async fn create_session(
    db: &DatabaseConnection,
    admin_id: i32,
    user_agent: Option<String>,
    length: SessionLength,
) -> Result<String, ApiError> {
    let token = random_token();
    let now = Utc::now();
    admin_session::ActiveModel {
        admin_user_id: Set(admin_id),
        token_hash: Set(sha256_hex(&token)),
        expires_at: Set((now + length.duration()).fixed_offset()),
        last_seen_at: Set(now.fixed_offset()),
        user_agent: Set(user_agent),
        created_at: Set(now.fixed_offset()),
        ..Default::default()
    }
    .insert(db)
    .await?;
    Ok(token)
}

pub async fn admin_exists(db: &DatabaseConnection) -> Result<bool, sea_orm::DbErr> {
    Ok(admin_user::Entity::find().count(db).await? > 0)
}

/// On a fresh install, issues a one-time setup code and prints it to the log.
pub async fn ensure_setup_code(db: &DatabaseConnection) -> Result<(), sea_orm::DbErr> {
    if admin_exists(db).await? {
        return Ok(());
    }
    let code = random_setup_code();
    let value = json!({ "codeHash": sha256_hex(&code), "failedAttempts": 0 });
    let now = Utc::now().fixed_offset();
    match app_setting::Entity::find_by_id(SETUP_KEY.to_string())
        .one(db)
        .await?
    {
        Some(existing) => {
            let mut am: app_setting::ActiveModel = existing.into();
            am.value = Set(value);
            am.updated_at = Set(now);
            am.update(db).await?;
        }
        None => {
            app_setting::ActiveModel {
                key: Set(SETUP_KEY.to_string()),
                value: Set(value),
                updated_at: Set(now),
            }
            .insert(db)
            .await?;
        }
    }
    say!("==================================================");
    say!(" Devup24 첫 설정 코드: {code}");
    say!(" 브라우저에서 관리 화면을 열고 이 코드를 입력하세요.");
    say!("==================================================");
    Ok(())
}

/// Whose live session the request carries.
pub async fn signed_in(
    db: &DatabaseConnection,
    headers: &HeaderMap,
) -> Result<Option<CurrentAdmin>, sea_orm::DbErr> {
    let Some(token) = session_token(headers) else {
        return Ok(None);
    };
    let Some(session) = admin_session::Entity::find()
        .filter(admin_session::Column::TokenHash.eq(sha256_hex(&token)))
        .filter(admin_session::Column::ExpiresAt.gt(Utc::now().fixed_offset()))
        .one(db)
        .await?
    else {
        return Ok(None);
    };
    let admin = admin_user::Entity::find_by_id(session.admin_user_id)
        .one(db)
        .await?;
    Ok(admin.map(|admin| CurrentAdmin {
        id: admin.id,
        username: admin.username,
        session_id: session.id,
    }))
}

/// Middleware: every /api route except PUBLIC_PATHS needs a live session, or comes from the gate of
/// the API keys (v1.rs), which has looked at the key.
pub async fn guard(State(state): State<AppState>, mut req: Request, next: Next) -> Response {
    if !needs_auth(req.uri().path()) || req.extensions().get::<ByKey>().is_some() {
        return next.run(req).await;
    }
    match signed_in(&state.db, req.headers()).await {
        Ok(Some(admin)) => {
            req.extensions_mut().insert(admin);
            // Only an admin may send this much.
            if req.uri().path().starts_with("/api/config-file/") {
                DefaultBodyLimit::max(config_file::MAX_BODY).apply(&mut req);
            }
            next.run(req).await
        }
        Ok(None) => ApiError::unauthorized().into_response(),
        Err(e) => ApiError::internal(e).into_response(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn public_paths_skip_auth() {
        assert!(!needs_auth("/health"));
        assert!(!needs_auth("/api/health"));
        assert!(!needs_auth("/api/setup"));
        assert!(!needs_auth("/api/auth/login"));
        assert!(!needs_auth("/api/public/status/devfive"));
        assert!(!needs_auth("/api/push/abc"));
        assert!(needs_auth("/api/monitors"));
        assert!(needs_auth("/api/auth/me"));
        assert!(needs_auth("/api/setupx"));
    }

    #[test]
    fn password_policy_matches_setup_screen() {
        assert!(check_password_policy("admin", "short-pw1").is_err());
        assert!(check_password_policy("admin", "admin").is_err());
        assert!(check_password_policy("devfive-ops", "DEVFIVE-OPS").is_err());
        assert!(check_password_policy("admin", "ten-chars!").is_ok());
        assert!(check_password_policy("admin", "한글비밀번호열자이상").is_ok());
    }

    #[test]
    fn password_round_trip() {
        let h = hash_password("correct horse").unwrap();
        assert!(h.starts_with("$argon2id$"));
        assert!(verify_password("correct horse", &h));
        assert!(!verify_password("wrong", &h));
        assert!(!verify_password("x", "not-a-hash"));
    }

    #[test]
    fn tokens_are_random_hex() {
        let a = random_token();
        assert_eq!(a.len(), 64);
        assert!(a.chars().all(|c| c.is_ascii_hexdigit()));
        assert_ne!(a, random_token());
        let code = random_setup_code();
        assert_eq!(code.len(), 8);
        assert!(code.chars().all(|c| c.is_ascii_digit()));
    }

    #[test]
    fn session_cookie_is_parsed_from_header() {
        let mut h = HeaderMap::new();
        let token = random_token();
        h.insert(
            header::COOKIE,
            HeaderValue::from_str(&format!("a=1; {SESSION_COOKIE}={token}; b=2")).unwrap(),
        );
        assert_eq!(session_token(&h), Some(token));
        let mut bad = HeaderMap::new();
        bad.insert(
            header::COOKIE,
            HeaderValue::from_static("devup24_session=short"),
        );
        assert_eq!(session_token(&bad), None);
    }

    #[test]
    fn sha256_is_stable() {
        assert_eq!(
            sha256_hex("abc"),
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );
    }
}
