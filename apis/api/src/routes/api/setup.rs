//! First-run setup (SCR-01): one-time code from the server log, first admin, language,
//! time zone and the default customer.

use chrono::Utc;
use garde::Validate;
use sea_orm::{ActiveModelTrait, EntityTrait, PaginatorTrait, Set, TransactionTrait};
use serde::{Deserialize, Serialize};
use vespera::Schema;
use vespera::Validated;
use vespera::axum::Json;
use vespera::axum::extract::State;
use vespera::axum::http::{HeaderMap, StatusCode, header};

use crate::auth::{self, MAX_FAILED_ATTEMPTS, SETUP_KEY};
use crate::error::{ApiError, ApiResult};
use crate::models::{admin_user, app_setting, customer};
use crate::routes::api::auth::MeResponse;
use crate::services::settings::{self, GENERAL_KEY, General, Language, valid_timezone};
use crate::utils::AppState;

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct SetupStatus {
    pub needs_setup: bool,
}

#[derive(Debug, Deserialize, Schema, Validate)]
#[serde(rename_all = "camelCase")]
pub struct SetupRequest {
    /// Eight-digit code printed in the server log.
    #[garde(length(chars, min = 8, max = 8))]
    pub setup_code: String,
    /// Letters and digits, 4 to 20 characters.
    #[garde(length(chars, min = 4, max = 20))]
    pub username: String,
    /// 10 to 128 characters, different from the username.
    #[garde(length(chars, min = 10, max = 128))]
    pub password: String,
    /// The first customer, e.g. "데브파이브(사내)". Defaults to "기본" while customers are hidden.
    #[garde(length(chars, min = 1, max = 100))]
    pub customer_name: Option<String>,
    /// Defaults to Korean.
    #[garde(skip)]
    pub language: Option<Language>,
    /// IANA time zone, defaults to "Asia/Seoul".
    #[garde(length(chars, min = 1, max = 64))]
    pub timezone: Option<String>,
}

/// Name of the customer created at setup when none is given.
pub const DEFAULT_CUSTOMER_NAME: &str = "기본";

#[vespera::route(get, tags = ["setup"])]
pub async fn status(State(state): State<AppState>) -> ApiResult<SetupStatus> {
    Ok(Json(SetupStatus {
        needs_setup: !auth::admin_exists(&state.db).await?,
    }))
}

pub fn valid_username(name: &str) -> bool {
    !name.is_empty() && name.chars().all(|c| c.is_ascii_alphanumeric())
}

#[vespera::route(post, tags = ["setup"], error_status = [400, 409, 422, 423])]
pub async fn complete(
    State(state): State<AppState>,
    headers: HeaderMap,
    Validated(Json(req)): Validated<Json<SetupRequest>>,
) -> Result<(HeaderMap, Json<MeResponse>), ApiError> {
    if auth::admin_exists(&state.db).await? {
        return Err(ApiError::conflict(
            "already_set_up",
            "이미 설정을 마쳤습니다. 로그인해 주세요",
        ));
    }
    if !valid_username(&req.username) {
        return Err(ApiError::invalid("아이디는 영문과 숫자만 쓸 수 있습니다"));
    }
    auth::check_password_policy(&req.username, &req.password)?;
    let defaults = General::default();
    let general = General {
        language: req.language.unwrap_or(defaults.language),
        timezone: req
            .timezone
            .as_deref()
            .map(str::trim)
            .map_or(defaults.timezone, str::to_string),
    };
    if !valid_timezone(&general.timezone) {
        return Err(ApiError::invalid("시간대 형식이 틀렸습니다"));
    }
    let Some(setting) = app_setting::Entity::find_by_id(SETUP_KEY.to_string())
        .one(&state.db)
        .await?
    else {
        auth::ensure_setup_code(&state.db).await?;
        return Err(ApiError::new(
            StatusCode::BAD_REQUEST,
            "setup_code_reissued",
            "설정 코드를 새로 만들었습니다. 서버 기록에서 새 코드를 확인해 주세요",
        ));
    };
    let failed = setting
        .value
        .get("failedAttempts")
        .and_then(|v| v.as_i64())
        .unwrap_or(0) as i32;
    if failed >= MAX_FAILED_ATTEMPTS {
        return Err(ApiError::new(
            StatusCode::LOCKED,
            "setup_locked",
            "코드를 5번 틀려 잠겼습니다. 앱을 다시 시작하면 새 코드가 나옵니다",
        ));
    }
    let expected = setting
        .value
        .get("codeHash")
        .and_then(|v| v.as_str())
        .unwrap_or_default()
        .to_string();
    if auth::sha256_hex(req.setup_code.trim()) != expected {
        let failed = failed + 1;
        let mut value = setting.value.clone();
        value["failedAttempts"] = serde_json::json!(failed);
        let mut am: app_setting::ActiveModel = setting.into();
        am.value = Set(value);
        am.updated_at = Set(Utc::now().fixed_offset());
        am.update(&state.db).await?;
        let left = MAX_FAILED_ATTEMPTS - failed;
        return Err(if left <= 0 {
            ApiError::new(
                StatusCode::LOCKED,
                "setup_locked",
                "코드를 5번 틀려 잠겼습니다. 앱을 다시 시작하면 새 코드가 나옵니다",
            )
        } else {
            ApiError::new(
                StatusCode::BAD_REQUEST,
                "wrong_setup_code",
                format!("설정 코드가 맞지 않습니다. {left}번 더 시도할 수 있습니다"),
            )
        });
    }

    let password_hash = auth::hash_password(&req.password)?;
    let now = Utc::now().fixed_offset();
    let txn = state.db.begin().await?;
    let admin = admin_user::ActiveModel {
        username: Set(req.username.clone()),
        password_hash: Set(password_hash),
        created_at: Set(now),
        ..Default::default()
    }
    .insert(&txn)
    .await?;
    if customer::Entity::find().count(&txn).await? == 0 {
        customer::ActiveModel {
            name: Set(req
                .customer_name
                .as_deref()
                .map(str::trim)
                .filter(|n| !n.is_empty())
                .unwrap_or(DEFAULT_CUSTOMER_NAME)
                .to_string()),
            is_default: Set(true),
            created_at: Set(now),
            ..Default::default()
        }
        .insert(&txn)
        .await?;
    }
    settings::put(&txn, GENERAL_KEY, &general).await?;
    app_setting::Entity::delete_by_id(SETUP_KEY.to_string())
        .exec(&txn)
        .await?;
    txn.commit().await?;

    let ua = headers
        .get(header::USER_AGENT)
        .and_then(|v| v.to_str().ok())
        .map(str::to_string);
    let token = auth::create_session(&state.db, admin.id, ua).await?;
    let mut out = HeaderMap::new();
    out.insert(
        header::SET_COOKIE,
        auth::session_cookie(&token, state.config.secure_cookies),
    );
    Ok((
        out,
        Json(MeResponse {
            id: admin.id,
            username: admin.username,
        }),
    ))
}

#[cfg(test)]
mod tests {
    use super::valid_username;

    #[test]
    fn usernames_are_letters_and_digits() {
        assert!(valid_username("admin"));
        assert!(valid_username("ops1"));
        assert!(!valid_username("ops.team-1_a"));
        assert!(!valid_username("관리자"));
        assert!(!valid_username("a b"));
        assert!(!valid_username(""));
    }
}
