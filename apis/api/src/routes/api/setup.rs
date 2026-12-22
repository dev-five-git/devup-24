//! First-run setup (SCR-01): one-time code from the server log, first admin, language,
//! time zone and the default customer.

use chrono::{DateTime, Duration, FixedOffset, Utc};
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
    /// Set while the code form is locked after five wrong codes (SCR-01-3).
    pub locked_until: Option<DateTime<FixedOffset>>,
    /// Server command that prints a new setup code.
    pub setup_code_command: String,
    /// Server command that prints a temporary password; append the username (SCR-02-6).
    pub reset_password_command: String,
    /// Server command that turns 2단계 인증 off; append the username (SCR-02-14).
    pub disable_two_factor_command: String,
    /// Where those commands are typed when it is not a server terminal: the Windows install
    /// says '관리자 권한 명령 프롬프트' (검수 00:16). None reads '서버'.
    pub admin_shell: Option<String>,
}

/// '관리자 권한 명령 프롬프트' on a Windows install (not a container), None elsewhere.
pub fn admin_shell(windows: bool, in_container: bool) -> Option<String> {
    (windows && !in_container).then(|| "관리자 권한 명령 프롬프트".to_string())
}

/// Minutes the code form stays locked after MAX_FAILED_ATTEMPTS wrong codes.
pub const SETUP_LOCK_MINUTES: i64 = 10;

fn locked_until(
    value: &serde_json::Value,
    now: DateTime<FixedOffset>,
) -> Option<DateTime<FixedOffset>> {
    value
        .get("lockedUntil")
        .and_then(|v| v.as_str())
        .and_then(|s| DateTime::parse_from_rfc3339(s).ok())
        .filter(|until| *until > now)
}

/// An admin command as shown on the screens: after DEVUP24_COMMAND when the install sets it (the
/// Linux service: "sudo devup24"), "docker exec" inside the container image, the plain binary
/// otherwise. `asks`: it is typed by a person with a username, so docker gets a terminal.
pub fn admin_command(
    command: &str,
    asks: bool,
    in_container: bool,
    configured: Option<&str>,
) -> String {
    match configured.map(str::trim).filter(|c| !c.is_empty()) {
        Some(c) => format!("{c} {command}"),
        None if in_container && asks => format!("docker exec -it devup24 devup24 {command}"),
        None if in_container => format!("docker exec devup24 devup24 {command}"),
        None => format!("devup24 {command}"),
    }
}

fn locked_error() -> ApiError {
    ApiError::new(
        StatusCode::LOCKED,
        "setup_locked",
        format!("설치 확인 코드를 5번 틀려 {SETUP_LOCK_MINUTES}분 동안 입력을 막았습니다."),
    )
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
    let needs_setup = !auth::admin_exists(&state.db).await?;
    // The image sets DEVUP24_CONTAINER; /.dockerenv covers images built from other files.
    let in_container = std::env::var_os("DEVUP24_CONTAINER").is_some()
        || std::path::Path::new("/.dockerenv").exists();
    let configured = std::env::var("DEVUP24_COMMAND").ok();
    let command =
        |name: &str, asks: bool| admin_command(name, asks, in_container, configured.as_deref());
    let locked = if needs_setup {
        app_setting::Entity::find_by_id(SETUP_KEY.to_string())
            .one(&state.db)
            .await?
            .and_then(|s| locked_until(&s.value, Utc::now().fixed_offset()))
    } else {
        None
    };
    Ok(Json(SetupStatus {
        needs_setup,
        locked_until: locked,
        setup_code_command: command("setup-code", false),
        reset_password_command: command("reset-password", true),
        disable_two_factor_command: command("disable-2fa", true),
        admin_shell: admin_shell(cfg!(windows), in_container),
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
    let now = Utc::now().fixed_offset();
    if locked_until(&setting.value, now).is_some() {
        return Err(locked_error());
    }
    // A lock that has run out starts a fresh round of attempts.
    let failed = if setting.value.get("lockedUntil").is_some() {
        0
    } else {
        setting
            .value
            .get("failedAttempts")
            .and_then(|v| v.as_i64())
            .unwrap_or(0) as i32
    };
    let expected = setting
        .value
        .get("codeHash")
        .and_then(|v| v.as_str())
        .unwrap_or_default()
        .to_string();
    if auth::sha256_hex(req.setup_code.trim()) != expected {
        let failed = failed + 1;
        let locked = failed >= MAX_FAILED_ATTEMPTS;
        let mut value = setting.value.clone();
        if let Some(map) = value.as_object_mut() {
            map.remove("lockedUntil");
        }
        value["failedAttempts"] = serde_json::json!(if locked { 0 } else { failed });
        if locked {
            value["lockedUntil"] =
                serde_json::json!((now + Duration::minutes(SETUP_LOCK_MINUTES)).to_rfc3339());
        }
        let mut am: app_setting::ActiveModel = setting.into();
        am.value = Set(value);
        am.updated_at = Set(now);
        am.update(&state.db).await?;
        return Err(if locked {
            locked_error()
        } else {
            ApiError::new(
                StatusCode::BAD_REQUEST,
                "wrong_setup_code",
                format!(
                    "코드가 맞지 않습니다. 남은 시도 {}번",
                    MAX_FAILED_ATTEMPTS - failed
                ),
            )
        });
    }

    let password_hash = auth::hash_password(&req.password)?;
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
    let token = auth::create_session(&state.db, admin.id, ua, auth::SessionLength::Browser).await?;
    let mut out = HeaderMap::new();
    out.insert(
        header::SET_COOKIE,
        auth::session_cookie(
            &token,
            state.config.secure_cookies,
            auth::SessionLength::Browser,
        ),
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
    use super::{admin_command, admin_shell, locked_until, valid_username};
    use chrono::{Duration, Utc};
    use rstest::rstest;

    #[test]
    fn lock_lasts_until_its_time() {
        let now = Utc::now().fixed_offset();
        let future =
            serde_json::json!({ "lockedUntil": (now + Duration::minutes(10)).to_rfc3339() });
        let past = serde_json::json!({ "lockedUntil": (now - Duration::minutes(1)).to_rfc3339() });
        assert!(locked_until(&future, now).is_some());
        assert!(locked_until(&past, now).is_none());
        assert!(locked_until(&serde_json::json!({}), now).is_none());
    }

    #[test]
    fn windows_says_where_to_type_the_commands() {
        assert_eq!(
            admin_shell(true, false).as_deref(),
            Some("관리자 권한 명령 프롬프트")
        );
        assert_eq!(admin_shell(true, true), None);
        assert_eq!(admin_shell(false, false), None);
    }

    /// The Linux service sets DEVUP24_COMMAND; it wins, and blank means unset.
    #[rstest]
    #[case::container(
        "setup-code",
        false,
        true,
        None,
        "docker exec devup24 devup24 setup-code"
    )]
    #[case::container_asks(
        "reset-password",
        true,
        true,
        None,
        "docker exec -it devup24 devup24 reset-password"
    )]
    #[case::container_two_factor(
        "disable-2fa",
        true,
        true,
        None,
        "docker exec -it devup24 devup24 disable-2fa"
    )]
    #[case::binary("setup-code", false, false, None, "devup24 setup-code")]
    #[case::binary_asks("reset-password", true, false, None, "devup24 reset-password")]
    #[case::service(
        "setup-code",
        false,
        false,
        Some("sudo devup24"),
        "sudo devup24 setup-code"
    )]
    #[case::service_asks(
        "reset-password",
        true,
        false,
        Some("sudo devup24"),
        "sudo devup24 reset-password"
    )]
    #[case::blank(
        "setup-code",
        false,
        true,
        Some(" "),
        "docker exec devup24 devup24 setup-code"
    )]
    fn commands_match_the_install(
        #[case] name: &str,
        #[case] asks: bool,
        #[case] in_container: bool,
        #[case] configured: Option<&str>,
        #[case] shown: &str,
    ) {
        assert_eq!(admin_command(name, asks, in_container, configured), shown);
    }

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
