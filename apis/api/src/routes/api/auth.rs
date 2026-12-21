//! Login, logout and the current admin (SCR-02).

use chrono::{Duration, Utc};
use garde::Validate;
use sea_orm::{ActiveModelTrait, ColumnTrait, EntityTrait, IntoActiveModel, QueryFilter, Set};
use serde::{Deserialize, Serialize};
use vespera::Schema;
use vespera::Validated;
use vespera::axum::extract::State;
use vespera::axum::http::{HeaderMap, StatusCode, header};
use vespera::axum::{Extension, Json};

use crate::auth::{self, CurrentAdmin, LOCK_MINUTES, MAX_FAILED_ATTEMPTS, SessionLength};
use crate::error::{ApiError, ApiResult};
use crate::models::{admin_session, admin_user};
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

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct Ack {
    pub ok: bool,
}

/// SCR-02-2 copy.
fn wrong_credentials(left: i32) -> ApiError {
    ApiError::new(
        StatusCode::UNAUTHORIZED,
        "wrong_credentials",
        format!(
            "아이디 또는 비밀번호가 맞지 않습니다. 남은 시도 {left}번. {MAX_FAILED_ATTEMPTS}번 틀리면 {LOCK_MINUTES}분 동안 잠깁니다."
        ),
    )
    .with_attempts_left(left)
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

#[vespera::route(post, path = "/login", tags = ["auth"], error_status = [401, 422, 423])]
pub async fn login(
    State(state): State<AppState>,
    headers: HeaderMap,
    Validated(Json(req)): Validated<Json<LoginRequest>>,
) -> Result<(HeaderMap, Json<MeResponse>), ApiError> {
    let now = Utc::now();
    let Some(user) = admin_user::Entity::find()
        .filter(admin_user::Column::Username.eq(req.username.trim()))
        .one(&state.db)
        .await?
    else {
        // Same answer as a wrong password: do not reveal which usernames exist.
        return Err(wrong_credentials(MAX_FAILED_ATTEMPTS - 1));
    };
    if let Some(until) = user.locked_until.map(|t| t.with_timezone(&Utc))
        && until > now
    {
        return Err(locked((until - now).num_seconds()));
    }
    if !auth::verify_password(&req.password, &user.password_hash) {
        let failed = user.failed_login_count + 1;
        let mut am = user.into_active_model();
        if failed >= MAX_FAILED_ATTEMPTS {
            am.failed_login_count = Set(0);
            am.locked_until = Set(Some((now + Duration::minutes(LOCK_MINUTES)).fixed_offset()));
            am.update(&state.db).await?;
            return Err(locked(LOCK_MINUTES * 60));
        }
        am.failed_login_count = Set(failed);
        am.update(&state.db).await?;
        return Err(wrong_credentials(MAX_FAILED_ATTEMPTS - failed));
    }
    let (id, username) = (user.id, user.username.clone());
    let mut am = user.into_active_model();
    am.failed_login_count = Set(0);
    am.locked_until = Set(None);
    am.last_login_at = Set(Some(now.fixed_offset()));
    am.update(&state.db).await?;

    let ua = headers
        .get(header::USER_AGENT)
        .and_then(|v| v.to_str().ok())
        .map(str::to_string);
    let length = if req.remember.unwrap_or(false) {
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
    Ok((out, Json(MeResponse { id, username })))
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
    others.exec(&state.db).await?;
    Ok(Json(Ack { ok: true }))
}

#[vespera::route(get, path = "/me", tags = ["auth"], error_status = [401])]
pub async fn me(Extension(admin): Extension<CurrentAdmin>) -> ApiResult<MeResponse> {
    Ok(Json(MeResponse {
        id: admin.id,
        username: admin.username,
    }))
}
