//! Login, logout and the current admin (SCR-02).

use std::time::Instant;

use chrono::{DateTime, Duration, Utc};
use garde::Validate;
use sea_orm::{
    ActiveModelTrait, ColumnTrait, DbErr, EntityTrait, IntoActiveModel, QueryFilter, QueryOrder,
    QuerySelect, Set,
};
use serde::{Deserialize, Serialize};
use vespera::Schema;
use vespera::Validated;
use vespera::axum::extract::{Query, State};
use vespera::axum::http::{HeaderMap, StatusCode, header};
use vespera::axum::{Extension, Json};

use crate::auth::{
    self, CHALLENGE_COOKIE, CHALLENGE_MINUTES, CurrentAdmin, LOCK_MINUTES, MAX_FAILED_ATTEMPTS,
    SessionLength,
};
use crate::error::{ApiError, ApiResult};
use crate::models::api_key_event::{self, ApiKeyEventKind};
use crate::models::config_event::{self, ConfigEventKind};
use crate::models::login_event::{self, LoginEventKind};
use crate::models::{admin_session, admin_user, login_challenge};
use crate::services::address_lock::{BLOCK_MINUTES, MAX_WRONG, SIGN_IN};
use crate::services::{login_log, two_factor};
use crate::utils::AppState;

#[derive(Debug, Clone, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct MeResponse {
    pub id: i32,
    pub username: String,
}

#[derive(Debug, Deserialize, Schema, Validate)]
#[serde(rename_all = "camelCase")]
pub struct LoginRequest {
    #[garde(length(chars, min = 1, max = 50))]
    pub username: String,
    #[garde(length(chars, min = 1, max = 128))]
    pub password: String,
    /// "로그인 유지 (7일)". Without it the session ends with the browser.
    #[garde(skip)]
    pub remember: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct LoginResponse {
    pub id: i32,
    pub username: String,
    /// The password was right and the number of 2단계 인증 is next: no session yet (/login/2fa).
    pub two_factor: bool,
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct WaitingLogin {
    pub username: String,
    /// secret.key is another one, so no number is right: only a recovery code finishes the login.
    pub secret_lost: bool,
    pub expires_at: DateTime<Utc>,
}

#[derive(Debug, Deserialize, Schema, Validate)]
#[serde(rename_all = "camelCase")]
pub struct SecondStep {
    #[garde(length(chars, min = 1, max = 32))]
    pub code: String,
    /// The code is one of the recovery codes (SCR-02-13), not the app's number.
    #[garde(skip)]
    pub recovery: bool,
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct Ack {
    pub ok: bool,
}

/// What was typed wrong: every one of them counts towards the lock (FR-005, FR-006).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Wrong {
    Password,
    Number,
    RecoveryCode,
}

impl Wrong {
    fn name(self) -> &'static str {
        match self {
            Self::Password => "비밀번호",
            Self::Number => "인증 번호",
            Self::RecoveryCode => "복구 코드",
        }
    }

    /// SCR-02-2, 02-12-2 copy.
    fn error(self, left: i32) -> ApiError {
        let (code, says) = match self {
            Self::Password => ("wrong_credentials", "아이디 또는 비밀번호가 맞지 않습니다"),
            Self::Number => ("wrong_number", "인증 번호가 맞지 않습니다"),
            Self::RecoveryCode => ("wrong_recovery_code", "복구 코드가 맞지 않습니다"),
        };
        ApiError::new(
            StatusCode::UNAUTHORIZED,
            code,
            format!(
                "{says}. 남은 시도 {left}번. {MAX_FAILED_ATTEMPTS}번 틀리면 {LOCK_MINUTES}분 동안 잠깁니다."
            ),
        )
        .with_attempts_left(left)
    }
}

/// SCR-02-3 copy.
fn locked(seconds: i64) -> ApiError {
    ApiError::new(
        StatusCode::LOCKED,
        "login_locked",
        format!(
            "비밀번호를 {MAX_FAILED_ATTEMPTS}번 틀려 {LOCK_MINUTES}분 동안 로그인을 막았습니다."
        ),
    )
    .with_retry_after(seconds)
}

/// Too much typed wrong from this address, whatever the usernames were (FR-006).
fn address_blocked(seconds: i64) -> ApiError {
    let minutes = (seconds + 59) / 60;
    ApiError::new(
        StatusCode::TOO_MANY_REQUESTS,
        "address_blocked",
        format!(
            "이 접속 주소에서 {MAX_WRONG}번 틀려 로그인을 막았습니다. {minutes}분 뒤 다시 시도해 주세요."
        ),
    )
    .with_retry_after(seconds)
}

/// While the username is locked or the address blocked, not even the right password is taken. With
/// both, the answer is the one that lasts longer (SCR-02-3-2).
fn ensure_open(state: &AppState, headers: &HeaderMap, lock: Option<i64>) -> Result<(), ApiError> {
    let block = login_log::one_visitor(headers)
        .and_then(|address| state.address_lock.blocked(&address, Instant::now()));
    match (lock, block) {
        (Some(lock), block) if block.is_none_or(|block| lock >= block) => Err(locked(lock)),
        (_, Some(block)) => Err(address_blocked(block)),
        _ => Ok(()),
    }
}

/// Counts a wrong try against the address. The answer when that was one too many.
fn count_address(state: &AppState, headers: &HeaderMap) -> Option<ApiError> {
    let address = login_log::one_visitor(headers)?;
    if !state.address_lock.wrong(&address, SIGN_IN, Instant::now()) {
        return None;
    }
    say!(
        "[로그인] {}에서 {MAX_WRONG}번 틀려 {BLOCK_MINUTES}분 동안 막습니다.",
        login_log::masked(&address)
    );
    Some(address_blocked((BLOCK_MINUTES * 60) as i64))
}

/// Written to 로그인 기록 of every admin: it keeps each of them out, whichever username it was.
async fn note_block(state: &AppState, headers: &HeaderMap) -> Result<(), DbErr> {
    for user in admin_user::Entity::find().all(&state.db).await? {
        login_log::record(
            &state.db,
            user.id,
            LoginEventKind::AddressBlocked,
            login_log::address(headers),
            Some(format!("{BLOCK_MINUTES}분 안에 {MAX_WRONG}번 틀림")),
        )
        .await?;
    }
    Ok(())
}

/// Seconds until the account may sign in again. None: it may.
fn lock_left(user: &admin_user::Model) -> Option<i64> {
    let left = user.locked_until?.with_timezone(&Utc) - Utc::now();
    (left > Duration::zero()).then(|| left.num_seconds())
}

/// While locked not even the right password or number is taken.
pub fn ensure_unlocked(user: &admin_user::Model) -> Result<(), ApiError> {
    lock_left(user).map_or(Ok(()), |seconds| Err(locked(seconds)))
}

/// One more wrong try, written to 로그인 기록. The fifth in a row locks the account and ends the
/// logins that wait for a number. Always the error to answer with.
pub async fn refuse(
    state: &AppState,
    user: admin_user::Model,
    headers: &HeaderMap,
    wrong: Wrong,
) -> ApiError {
    count_wrong(state, user, headers, wrong)
        .await
        .unwrap_or_else(ApiError::from)
}

async fn count_wrong(
    state: &AppState,
    user: admin_user::Model,
    headers: &HeaderMap,
    wrong: Wrong,
) -> Result<ApiError, DbErr> {
    // Before anything is awaited: tries sent at the same moment are all counted.
    let blocked = count_address(state, headers);
    let (id, failed) = (user.id, user.failed_login_count + 1);
    let lock = failed >= MAX_FAILED_ATTEMPTS;
    let address = login_log::address(headers);
    let mut am = user.into_active_model();
    am.failed_login_count = Set(if lock { 0 } else { failed });
    if lock {
        am.locked_until = Set(Some(
            (Utc::now() + Duration::minutes(LOCK_MINUTES)).fixed_offset(),
        ));
    }
    am.update(&state.db).await?;
    let tries = format!("{} 틀림 ({failed}/{MAX_FAILED_ATTEMPTS})", wrong.name());
    login_log::record(
        &state.db,
        id,
        LoginEventKind::Failed,
        address.clone(),
        Some(tries),
    )
    .await?;
    if blocked.is_some() {
        note_block(state, headers).await?;
    }
    if !lock {
        return Ok(blocked.unwrap_or_else(|| wrong.error(MAX_FAILED_ATTEMPTS - failed)));
    }
    two_factor::drop_challenges(&state.db, id).await?;
    login_log::record(
        &state.db,
        id,
        LoginEventKind::Locked,
        address,
        Some(format!("연속 {MAX_FAILED_ATTEMPTS}번 틀림")),
    )
    .await?;
    Ok(locked(LOCK_MINUTES * 60))
}

/// A username nobody has: the same tries left and the same lock as an account, so the answers do
/// not tell which usernames exist.
async fn count_unknown(
    state: &AppState,
    headers: &HeaderMap,
    username: &str,
) -> Result<ApiError, DbErr> {
    let blocked = count_address(state, headers);
    let left = state.unknown_names.wrong(username, Instant::now());
    if blocked.is_some() {
        note_block(state, headers).await?;
    }
    if left == 0 {
        return Ok(locked(LOCK_MINUTES * 60));
    }
    Ok(blocked.unwrap_or_else(|| Wrong::Password.error(left)))
}

/// Signed in: the wrong tries are forgotten and the session cookie goes out.
async fn sign_in(
    state: &AppState,
    user: admin_user::Model,
    headers: &HeaderMap,
    remember: bool,
    note: Option<&str>,
) -> Result<(HeaderMap, Json<LoginResponse>), ApiError> {
    let (id, username) = (user.id, user.username.clone());
    let mut am = user.into_active_model();
    am.failed_login_count = Set(0);
    am.locked_until = Set(None);
    am.last_login_at = Set(Some(Utc::now().fixed_offset()));
    am.update(&state.db).await?;
    login_log::record(
        &state.db,
        id,
        LoginEventKind::Success,
        login_log::address(headers),
        note.map(str::to_string),
    )
    .await?;

    let ua = headers
        .get(header::USER_AGENT)
        .and_then(|v| v.to_str().ok())
        .map(str::to_string);
    let length = if remember {
        SessionLength::Remembered
    } else {
        SessionLength::Browser
    };
    let token = auth::create_session(&state.db, id, ua, length).await?;
    let mut out = HeaderMap::new();
    out.insert(
        header::SET_COOKIE,
        auth::session_cookie(&token, state.config.secure_cookies, length),
    );
    Ok((
        out,
        Json(LoginResponse {
            id,
            username,
            two_factor: false,
        }),
    ))
}

#[vespera::route(post, path = "/login", tags = ["auth"], error_status = [401, 422, 423, 429])]
pub async fn login(
    State(state): State<AppState>,
    headers: HeaderMap,
    Validated(Json(req)): Validated<Json<LoginRequest>>,
) -> Result<(HeaderMap, Json<LoginResponse>), ApiError> {
    let username = req.username.trim();
    let found = admin_user::Entity::find()
        .filter(admin_user::Column::Username.eq(username))
        .one(&state.db)
        .await?;
    // Nothing is awaited from here until a wrong password is counted.
    let lock = match &found {
        Some(user) => lock_left(user),
        None => state.unknown_names.locked(username, Instant::now()),
    };
    ensure_open(&state, &headers, lock)?;
    let Some(user) = found else {
        // As much work as checking a password, so the time does not tell either.
        auth::hash_password(&req.password)?;
        return Err(count_unknown(&state, &headers, username).await?);
    };
    if !auth::verify_password(&req.password, &user.password_hash) {
        return Err(refuse(&state, user, &headers, Wrong::Password).await);
    }
    let remember = req.remember.unwrap_or(false);
    if user.totp_secret.is_none() {
        return sign_in(&state, user, &headers, remember, None).await;
    }
    // The wrong tries stay counted until the number is right too: a known password must not
    // give new tries at the number.
    let token = auth::random_token();
    login_challenge::ActiveModel {
        admin_user_id: Set(user.id),
        token_hash: Set(auth::sha256_hex(&token)),
        remember: Set(remember),
        expires_at: Set((Utc::now() + Duration::minutes(CHALLENGE_MINUTES)).fixed_offset()),
        ..Default::default()
    }
    .insert(&state.db)
    .await?;
    let mut out = HeaderMap::new();
    out.insert(
        header::SET_COOKIE,
        auth::challenge_cookie(&token, state.config.secure_cookies),
    );
    Ok((
        out,
        Json(LoginResponse {
            id: user.id,
            username: user.username,
            two_factor: true,
        }),
    ))
}

/// The login the browser is in the middle of. Gone after five minutes, after a lock, and when
/// 2단계 인증 was turned off meanwhile.
async fn waiting_login(
    state: &AppState,
    headers: &HeaderMap,
) -> Result<(login_challenge::Model, admin_user::Model), ApiError> {
    let over = || {
        ApiError::new(
            StatusCode::UNAUTHORIZED,
            "login_over",
            "시간이 지나 처음부터 다시 로그인해 주세요",
        )
    };
    let token = auth::cookie_token(headers, CHALLENGE_COOKIE).ok_or_else(over)?;
    let waiting = login_challenge::Entity::find()
        .filter(login_challenge::Column::TokenHash.eq(auth::sha256_hex(&token)))
        .filter(login_challenge::Column::ExpiresAt.gt(Utc::now().fixed_offset()))
        .one(&state.db)
        .await?
        .ok_or_else(over)?;
    let user = admin_user::Entity::find_by_id(waiting.admin_user_id)
        .one(&state.db)
        .await?
        .filter(|u| u.totp_secret.is_some())
        .ok_or_else(over)?;
    Ok((waiting, user))
}

/// Whether /login/2fa still has a login to finish (SCR-02-12, 02-12-3).
#[vespera::route(get, path = "/login/two-factor", tags = ["auth"], error_status = [401])]
pub async fn waiting(State(state): State<AppState>, headers: HeaderMap) -> ApiResult<WaitingLogin> {
    let (waiting, user) = waiting_login(&state, &headers).await?;
    Ok(Json(WaitingLogin {
        secret_lost: two_factor::secret_lost(&user),
        username: user.username,
        expires_at: waiting.expires_at.with_timezone(&Utc),
    }))
}

/// The second step: the authenticator app's number, or a recovery code in its place.
#[vespera::route(post, path = "/login/two-factor", tags = ["auth"], error_status = [401, 409, 422, 423, 429])]
pub async fn finish_login(
    State(state): State<AppState>,
    headers: HeaderMap,
    Validated(Json(req)): Validated<Json<SecondStep>>,
) -> Result<(HeaderMap, Json<LoginResponse>), ApiError> {
    let (waiting, user) = waiting_login(&state, &headers).await?;
    ensure_open(&state, &headers, lock_left(&user))?;
    if !req.recovery && two_factor::secret_lost(&user) {
        // Not a wrong try: the app may show the right number.
        return Err(ApiError::conflict(
            "two_factor_secret_lost",
            "서버의 열쇠 파일이 바뀌어 인증 번호를 확인할 수 없습니다. 복구 코드로 로그인해 주세요.",
        ));
    }
    let (passed, wrong, note) = if req.recovery {
        (
            two_factor::spend_recovery_code(&state.db, user.id, &req.code).await?,
            Wrong::RecoveryCode,
            "복구 코드 사용",
        )
    } else {
        (
            two_factor::spend_number(&state.db, &user, &req.code).await?,
            Wrong::Number,
            "2단계 인증 통과",
        )
    };
    if !passed {
        return Err(refuse(&state, user, &headers, wrong).await);
    }
    login_challenge::Entity::delete_by_id(waiting.id)
        .exec(&state.db)
        .await?;
    let (mut out, body) = sign_in(&state, user, &headers, waiting.remember, Some(note)).await?;
    out.append(
        header::SET_COOKIE,
        auth::clear_challenge_cookie(state.config.secure_cookies),
    );
    Ok((out, body))
}

/// [다른 계정으로 로그인]: this login is thrown away.
#[vespera::route(delete, path = "/login/two-factor", tags = ["auth"])]
pub async fn abandon_login(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<(HeaderMap, Json<Ack>), ApiError> {
    if let Some(token) = auth::cookie_token(&headers, CHALLENGE_COOKIE) {
        login_challenge::Entity::delete_many()
            .filter(login_challenge::Column::TokenHash.eq(auth::sha256_hex(&token)))
            .exec(&state.db)
            .await?;
    }
    let mut out = HeaderMap::new();
    out.insert(
        header::SET_COOKIE,
        auth::clear_challenge_cookie(state.config.secure_cookies),
    );
    Ok((out, Json(Ack { ok: true })))
}

#[vespera::route(post, path = "/logout", tags = ["auth"])]
pub async fn logout(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<(HeaderMap, Json<Ack>), ApiError> {
    if let Some(token) = auth::session_token(&headers) {
        admin_session::Entity::delete_many()
            .filter(admin_session::Column::TokenHash.eq(auth::sha256_hex(&token)))
            .exec(&state.db)
            .await?;
    }
    let mut out = HeaderMap::new();
    out.insert(
        header::SET_COOKIE,
        auth::clear_cookie(state.config.secure_cookies),
    );
    Ok((out, Json(Ack { ok: true })))
}

#[derive(Debug, Deserialize, Schema, Validate)]
#[serde(rename_all = "camelCase")]
pub struct PasswordChange {
    #[garde(length(chars, min = 1, max = 128))]
    pub current_password: String,
    /// 10 to 128 characters, different from the username. The minimum is checked by
    /// check_password_policy so the error reads "비밀번호는 10자 이상이어야 합니다" (02-8 명세).
    #[garde(length(chars, min = 1, max = 128))]
    pub new_password: String,
}

/// Changes the signed-in admin's password and ends every other session of that account.
#[vespera::route(put, path = "/password", tags = ["auth"], error_status = [401, 422])]
pub async fn change_password(
    State(state): State<AppState>,
    Extension(admin): Extension<CurrentAdmin>,
    headers: HeaderMap,
    Validated(Json(req)): Validated<Json<PasswordChange>>,
) -> ApiResult<Ack> {
    let user = admin_user::Entity::find_by_id(admin.id)
        .one(&state.db)
        .await?
        .ok_or_else(ApiError::unauthorized)?;
    if !auth::verify_password(&req.current_password, &user.password_hash) {
        return Err(ApiError::new(
            StatusCode::UNAUTHORIZED,
            "wrong_password",
            "지금 비밀번호가 맞지 않습니다",
        ));
    }
    if req.new_password == req.current_password {
        return Err(ApiError::invalid(
            "새 비밀번호는 지금 비밀번호와 달라야 합니다",
        ));
    }
    auth::check_password_policy(&user.username, &req.new_password)?;
    let mut am = user.into_active_model();
    am.password_hash = Set(auth::hash_password(&req.new_password)?);
    am.updated_at = Set(Some(Utc::now().fixed_offset()));
    am.update(&state.db).await?;
    let mut others = admin_session::Entity::delete_many()
        .filter(admin_session::Column::AdminUserId.eq(admin.id));
    if let Some(token) = auth::session_token(&headers) {
        others = others.filter(admin_session::Column::TokenHash.ne(auth::sha256_hex(&token)));
    }
    let ended = others.exec(&state.db).await?.rows_affected;
    login_log::record(
        &state.db,
        admin.id,
        LoginEventKind::PasswordChanged,
        login_log::address(&headers),
        (ended > 0).then(|| format!("다른 로그인 {ended}곳 끊음")),
    )
    .await?;
    Ok(Json(Ack { ok: true }))
}

#[derive(Debug, Deserialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct LoginEventsQuery {
    /// 1 to 500, default 50.
    pub limit: Option<u64>,
}

/// What happened to an account or with an API 키 (13-2, 13-2-5).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub enum SecurityEventKind {
    Success,
    Failed,
    Locked,
    AddressBlocked,
    PasswordChanged,
    TwoFactorOn,
    TwoFactorOff,
    RecoveryCodesRenewed,
    ApiKeyIssued,
    ApiKeyOn,
    ApiKeyOff,
    ApiKeyDeleted,
    ApiKeyRefused,
    SecretsExported,
    SettingsImported,
}

impl From<ConfigEventKind> for SecurityEventKind {
    fn from(kind: ConfigEventKind) -> Self {
        match kind {
            ConfigEventKind::SecretsExported => Self::SecretsExported,
            ConfigEventKind::Imported => Self::SettingsImported,
        }
    }
}

impl From<LoginEventKind> for SecurityEventKind {
    fn from(kind: LoginEventKind) -> Self {
        match kind {
            LoginEventKind::Success => Self::Success,
            LoginEventKind::Failed => Self::Failed,
            LoginEventKind::Locked => Self::Locked,
            LoginEventKind::AddressBlocked => Self::AddressBlocked,
            LoginEventKind::PasswordChanged => Self::PasswordChanged,
            LoginEventKind::TwoFactorOn => Self::TwoFactorOn,
            LoginEventKind::TwoFactorOff => Self::TwoFactorOff,
            LoginEventKind::RecoveryCodesRenewed => Self::RecoveryCodesRenewed,
        }
    }
}

impl From<ApiKeyEventKind> for SecurityEventKind {
    fn from(kind: ApiKeyEventKind) -> Self {
        match kind {
            ApiKeyEventKind::Issued => Self::ApiKeyIssued,
            ApiKeyEventKind::On => Self::ApiKeyOn,
            ApiKeyEventKind::Off => Self::ApiKeyOff,
            ApiKeyEventKind::Deleted => Self::ApiKeyDeleted,
            ApiKeyEventKind::Refused => Self::ApiKeyRefused,
        }
    }
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct LoginEventItem {
    /// "login-7", "key-7" or "config-7": they come from three tables.
    pub id: String,
    pub kind: SecurityEventKind,
    /// 내용, e.g. "비밀번호 틀림 (1/5)", or the names of a key and its customer.
    pub note: Option<String>,
    /// "211.45.xx.xx": the last two parts are never sent.
    pub address: Option<String>,
    pub occurred_at: DateTime<Utc>,
}

/// 보안 기록 (최근 90일), newest first (SCR-13-2): those of the account, and everything done with
/// the API 키 or a 설정 파일, which are of no account.
#[vespera::route(get, path = "/events", tags = ["auth"])]
pub async fn events(
    State(state): State<AppState>,
    Extension(admin): Extension<CurrentAdmin>,
    Query(q): Query<LoginEventsQuery>,
) -> ApiResult<Vec<LoginEventItem>> {
    let since = (Utc::now() - Duration::days(login_log::KEPT_DAYS)).fixed_offset();
    let limit = q.limit.unwrap_or(50).clamp(1, 500);
    let mut items: Vec<LoginEventItem> = login_event::Entity::find()
        .filter(login_event::Column::AdminUserId.eq(admin.id))
        .filter(login_event::Column::OccurredAt.gte(since))
        .order_by_desc(login_event::Column::OccurredAt)
        .order_by_desc(login_event::Column::Id)
        .limit(limit)
        .all(&state.db)
        .await?
        .into_iter()
        .map(|r| LoginEventItem {
            id: format!("login-{}", r.id),
            kind: r.kind.into(),
            note: r.note,
            address: r.address.as_deref().map(login_log::masked),
            occurred_at: r.occurred_at.with_timezone(&Utc),
        })
        .collect();
    items.extend(
        api_key_event::Entity::find()
            .filter(api_key_event::Column::OccurredAt.gte(since))
            .order_by_desc(api_key_event::Column::OccurredAt)
            .order_by_desc(api_key_event::Column::Id)
            .limit(limit)
            .all(&state.db)
            .await?
            .into_iter()
            .map(|r| LoginEventItem {
                id: format!("key-{}", r.id),
                kind: r.kind.into(),
                note: Some(r.note),
                address: r.address.as_deref().map(login_log::masked),
                occurred_at: r.occurred_at.with_timezone(&Utc),
            }),
    );
    items.extend(
        config_event::Entity::find()
            .filter(config_event::Column::OccurredAt.gte(since))
            .order_by_desc(config_event::Column::OccurredAt)
            .order_by_desc(config_event::Column::Id)
            .limit(limit)
            .all(&state.db)
            .await?
            .into_iter()
            .map(|r| LoginEventItem {
                id: format!("config-{}", r.id),
                kind: r.kind.into(),
                note: Some(r.note),
                address: r.address.as_deref().map(login_log::masked),
                occurred_at: r.occurred_at.with_timezone(&Utc),
            }),
    );
    // Each came newest first, and a stable sort keeps the order of those of one moment.
    items.sort_by_key(|item| std::cmp::Reverse(item.occurred_at));
    items.truncate(usize::try_from(limit).unwrap_or(usize::MAX));
    Ok(Json(items))
}

#[vespera::route(get, path = "/me", tags = ["auth"], error_status = [401])]
pub async fn me(Extension(admin): Extension<CurrentAdmin>) -> ApiResult<MeResponse> {
    Ok(Json(MeResponse {
        id: admin.id,
        username: admin.username,
    }))
}
