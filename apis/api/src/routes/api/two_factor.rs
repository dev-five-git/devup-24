//! 설정 > 보안: turning 2단계 인증 on and off, and its recovery codes (SCR-13-2, 13-3).

use chrono::{DateTime, Utc};
use garde::Validate;
use sea_orm::{ActiveModelTrait, EntityTrait, IntoActiveModel, Set, TransactionTrait};
use serde::{Deserialize, Serialize};
use vespera::Schema;
use vespera::Validated;
use vespera::axum::extract::State;
use vespera::axum::http::{HeaderMap, StatusCode};
use vespera::axum::{Extension, Json};

use crate::auth::{self, CurrentAdmin};
use crate::error::{ApiError, ApiResult};
use crate::models::admin_user;
use crate::models::login_event::LoginEventKind;
use crate::routes::api::auth::{Ack, Wrong, ensure_unlocked, refuse};
use crate::services::secrets::{self, Secret};
use crate::services::{login_log, two_factor};
use crate::utils::AppState;

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct TwoFactorStatus {
    pub enabled: bool,
    /// '2026-11-06부터 켜져 있습니다'.
    pub enabled_at: Option<DateTime<Utc>>,
    /// Three or fewer: the screen asks to get new ones (SCR-13-2-3).
    pub recovery_codes_left: u64,
    /// secret.key is another one, so no number is right: 끄기 asks for a recovery code instead.
    pub secret_lost: bool,
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct TwoFactorSetup {
    /// For typing into the app by hand.
    pub secret: String,
    /// The QR code row by row, '1' for a dark square.
    pub qr: Vec<String>,
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct RecoveryCodes {
    /// Ten codes, sent this once and never again.
    pub codes: Vec<String>,
}

#[derive(Debug, Deserialize, Schema, Validate)]
#[serde(rename_all = "camelCase")]
pub struct NumberInput {
    #[garde(length(chars, min = 1, max = 32))]
    pub code: String,
}

#[derive(Debug, Deserialize, Schema, Validate)]
#[serde(rename_all = "camelCase")]
pub struct PasswordInput {
    #[garde(length(chars, min = 1, max = 128))]
    pub password: String,
}

#[derive(Debug, Deserialize, Schema, Validate)]
#[serde(rename_all = "camelCase")]
pub struct TurnOffInput {
    #[garde(length(chars, min = 1, max = 128))]
    pub password: String,
    #[garde(length(chars, min = 1, max = 32))]
    pub code: String,
}

pub async fn account(
    state: &AppState,
    admin: &CurrentAdmin,
) -> Result<admin_user::Model, ApiError> {
    admin_user::Entity::find_by_id(admin.id)
        .one(&state.db)
        .await?
        .ok_or_else(ApiError::unauthorized)
}

fn already_on() -> ApiError {
    ApiError::conflict("two_factor_on", "2단계 인증이 이미 켜져 있습니다")
}

fn not_on() -> ApiError {
    ApiError::conflict("two_factor_off", "2단계 인증이 꺼져 있습니다")
}

#[vespera::route(get, tags = ["two-factor"])]
pub async fn status(
    State(state): State<AppState>,
    Extension(admin): Extension<CurrentAdmin>,
) -> ApiResult<TwoFactorStatus> {
    let user = account(&state, &admin).await?;
    Ok(Json(TwoFactorStatus {
        enabled: user.totp_secret.is_some(),
        enabled_at: user.totp_enabled_at.map(|t| t.with_timezone(&Utc)),
        recovery_codes_left: two_factor::recovery_codes_left(&state.db, user.id).await?,
        secret_lost: two_factor::secret_lost(&user),
    }))
}

/// 켜기 1단계 (SCR-13-3): a new secret to put into the app. Nothing is on yet, and asking again
/// makes another one.
#[vespera::route(post, path = "/setup", tags = ["two-factor"], error_status = [409])]
pub async fn setup(
    State(state): State<AppState>,
    Extension(admin): Extension<CurrentAdmin>,
) -> ApiResult<TwoFactorSetup> {
    let user = account(&state, &admin).await?;
    if user.totp_secret.is_some() {
        return Err(already_on());
    }
    let secret = two_factor::new_secret();
    let qr = two_factor::qr_rows(&two_factor::otpauth_url(&user.username, &secret));
    let mut am = user.into_active_model();
    am.totp_pending = Set(Some(secrets::seal(Secret::TwoFactor, &secret)));
    am.update(&state.db).await?;
    Ok(Json(TwoFactorSetup { secret, qr }))
}

/// 켜기 1단계 [다음]: on once the app's number is right. Answers with the recovery codes of
/// 2단계 (SCR-13-3-2).
#[vespera::route(post, path = "/enable", tags = ["two-factor"], error_status = [409, 422])]
pub async fn enable(
    State(state): State<AppState>,
    Extension(admin): Extension<CurrentAdmin>,
    headers: HeaderMap,
    Validated(Json(req)): Validated<Json<NumberInput>>,
) -> ApiResult<RecoveryCodes> {
    let user = account(&state, &admin).await?;
    if user.totp_secret.is_some() {
        return Err(already_on());
    }
    let pending = user.totp_pending.clone().and_then(|stored| {
        let secret = secrets::open(Secret::TwoFactor, &stored).ok()?;
        Some((stored, secret))
    });
    let Some((stored, secret)) = pending else {
        return Err(ApiError::conflict(
            "two_factor_not_started",
            "QR 코드를 다시 받아 주세요",
        ));
    };
    let now = Utc::now();
    let Some(step) = two_factor::matching_step(&secret, &req.code, now, None) else {
        return Err(ApiError::new(
            StatusCode::UNPROCESSABLE_ENTITY,
            "wrong_number",
            "번호를 다시 확인해 주세요. 앱의 번호는 30초마다 바뀝니다.",
        ));
    };
    let txn = state.db.begin().await?;
    let id = user.id;
    let mut am = user.into_active_model();
    am.totp_secret = Set(Some(stored));
    am.totp_pending = Set(None);
    am.totp_enabled_at = Set(Some(now.fixed_offset()));
    am.totp_last_step = Set(Some(step));
    am.update(&txn).await?;
    let codes = two_factor::renew_recovery_codes(&txn, id).await?;
    login_log::record(
        &txn,
        id,
        LoginEventKind::TwoFactorOn,
        login_log::address(&headers),
        None,
    )
    .await?;
    txn.commit().await?;
    Ok(Json(RecoveryCodes { codes }))
}

/// [복구 코드 새로 받기]: asks for the password again; the old codes stop working at once.
#[vespera::route(post, path = "/recovery-codes", tags = ["two-factor"], error_status = [401, 409, 422, 423, 429])]
pub async fn renew(
    State(state): State<AppState>,
    Extension(admin): Extension<CurrentAdmin>,
    headers: HeaderMap,
    Validated(Json(req)): Validated<Json<PasswordInput>>,
) -> ApiResult<RecoveryCodes> {
    let user = account(&state, &admin).await?;
    if user.totp_secret.is_none() {
        return Err(not_on());
    }
    ensure_unlocked(&user)?;
    if !auth::verify_password(&req.password, &user.password_hash) {
        return Err(refuse(&state, user, &headers, Wrong::Password).await);
    }
    let txn = state.db.begin().await?;
    let codes = two_factor::renew_recovery_codes(&txn, user.id).await?;
    login_log::record(
        &txn,
        user.id,
        LoginEventKind::RecoveryCodesRenewed,
        login_log::address(&headers),
        None,
    )
    .await?;
    txn.commit().await?;
    Ok(Json(RecoveryCodes { codes }))
}

/// 끄기 (SCR-13-3-3): the password and the app's number, both. Wrong ones count towards the
/// lock, so a stolen session cannot try numbers without end. A recovery code stands in for the
/// number when no number can be right any more.
#[vespera::route(post, path = "/disable", tags = ["two-factor"], error_status = [401, 409, 422, 423, 429])]
pub async fn disable(
    State(state): State<AppState>,
    Extension(admin): Extension<CurrentAdmin>,
    headers: HeaderMap,
    Validated(Json(req)): Validated<Json<TurnOffInput>>,
) -> ApiResult<Ack> {
    let user = account(&state, &admin).await?;
    if user.totp_secret.is_none() {
        return Err(not_on());
    }
    ensure_unlocked(&user)?;
    if !auth::verify_password(&req.password, &user.password_hash) {
        return Err(refuse(&state, user, &headers, Wrong::Password).await);
    }
    let (passed, wrong) = if two_factor::secret_lost(&user) {
        let spent = two_factor::spend_recovery_code(&state.db, user.id, &req.code).await?;
        (spent, Wrong::RecoveryCode)
    } else {
        let spent = two_factor::spend_number(&state.db, &user, &req.code).await?;
        (spent, Wrong::Number)
    };
    if !passed {
        return Err(refuse(&state, user, &headers, wrong).await);
    }
    let txn = state.db.begin().await?;
    two_factor::turn_off(&txn, user.id).await?;
    login_log::record(
        &txn,
        user.id,
        LoginEventKind::TwoFactorOff,
        login_log::address(&headers),
        None,
    )
    .await?;
    txn.commit().await?;
    Ok(Json(Ack { ok: true }))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::cli;
    use crate::models::admin_session;
    use crate::models::api_key_event::ApiKeyEventKind;
    use crate::routes::api::auth::{
        LoginEventsQuery, LoginRequest, LoginResponse, SecondStep, SecurityEventKind,
        abandon_login, events, finish_login, login, waiting,
    };
    use crate::routes::api::system::warnings;
    use crate::services::address_lock::SIGN_IN;
    use crate::services::summaries::testing::state;
    use rstest::rstest;
    use sea_orm::PaginatorTrait;
    use vespera::axum::extract::Query;
    use vespera::axum::http::{HeaderValue, header};

    const PASSWORD: &str = "devup24-pass!";

    struct Install {
        state: AppState,
        admin: Extension<CurrentAdmin>,
    }

    async fn install() -> Install {
        let state = state().await;
        let user = admin_user::ActiveModel {
            username: Set("admin".to_string()),
            password_hash: Set(auth::hash_password(PASSWORD).unwrap()),
            created_at: Set(Utc::now().fixed_offset()),
            ..Default::default()
        }
        .insert(&state.db)
        .await
        .unwrap();
        Install {
            state,
            admin: Extension(CurrentAdmin {
                id: user.id,
                username: user.username,
                session_id: 0,
            }),
        }
    }

    impl Install {
        fn state(&self) -> State<AppState> {
            State(self.state.clone())
        }

        /// Turns it on with the number of now; number_in(…, 1) is then the next unused one.
        async fn turned_on(&self) -> (String, Vec<String>) {
            let Json(begun) = setup(self.state(), self.admin.clone()).await.unwrap();
            let Json(on) = enable(
                self.state(),
                self.admin.clone(),
                HeaderMap::new(),
                Validated(Json(NumberInput {
                    code: two_factor::number_in(&begun.secret, 0),
                })),
            )
            .await
            .unwrap();
            (begun.secret, on.codes)
        }

        async fn password(
            &self,
            password: &str,
        ) -> Result<(HeaderMap, Json<LoginResponse>), ApiError> {
            login(
                self.state(),
                HeaderMap::new(),
                Validated(Json(LoginRequest {
                    username: "admin".to_string(),
                    password: password.to_string(),
                    remember: Some(true),
                })),
            )
            .await
        }

        /// The browser's cookies after the password was right.
        async fn waiting(&self) -> HeaderMap {
            let (sent, Json(body)) = self.password(PASSWORD).await.unwrap();
            assert!(body.two_factor);
            let mut cookies = HeaderMap::new();
            let set = sent[header::SET_COOKIE].to_str().unwrap();
            assert!(set.starts_with("devup24_2fa=") && set.contains("; Max-Age=300"));
            let pair = set.split(';').next().unwrap();
            cookies.insert(header::COOKIE, HeaderValue::from_str(pair).unwrap());
            cookies
        }

        async fn second(
            &self,
            cookies: &HeaderMap,
            code: &str,
            recovery: bool,
        ) -> Result<(HeaderMap, Json<LoginResponse>), ApiError> {
            finish_login(
                self.state(),
                cookies.clone(),
                Validated(Json(SecondStep {
                    code: code.to_string(),
                    recovery,
                })),
            )
            .await
        }

        async fn notes(&self) -> Vec<(SecurityEventKind, Option<String>)> {
            let all = Query(LoginEventsQuery { limit: None });
            let Json(rows) = events(self.state(), self.admin.clone(), all).await.unwrap();
            rows.into_iter().map(|r| (r.kind, r.note)).collect()
        }
    }

    fn code<T>(result: Result<T, ApiError>) -> (u16, String) {
        let error = result.err().expect("refused");
        (error.status, error.code)
    }

    fn cookies_of(sent: &HeaderMap) -> Vec<&str> {
        sent.get_all(header::SET_COOKIE)
            .iter()
            .filter_map(|v| v.to_str().ok()?.split_once('=').map(|(name, _)| name))
            .collect()
    }

    #[tokio::test]
    async fn without_it_the_password_signs_in() {
        let it = install().await;
        let (sent, Json(body)) = it.password(PASSWORD).await.unwrap();
        assert!(!body.two_factor);
        assert_eq!(cookies_of(&sent), ["devup24_session"]);
        assert_eq!(it.notes().await, [(SecurityEventKind::Success, None)]);
    }

    #[tokio::test]
    async fn what_was_done_with_api_keys_is_told_among_the_logins() {
        let it = install().await;
        let _ = it.password(PASSWORD).await.unwrap();
        let note = "배포 자동화 · 데브파이브(사내)".to_string();
        login_log::record_key(&it.state.db, ApiKeyEventKind::Issued, None, note.clone())
            .await
            .unwrap();
        let _ = it.password(PASSWORD).await.unwrap();
        assert_eq!(
            it.notes().await,
            [
                (SecurityEventKind::Success, None),
                (SecurityEventKind::ApiKeyIssued, Some(note)),
                (SecurityEventKind::Success, None),
            ]
        );
    }

    #[tokio::test]
    async fn it_is_on_only_after_a_right_number() {
        let it = install().await;
        let number = |code: &str| {
            Validated(Json(NumberInput {
                code: code.to_string(),
            }))
        };
        let early = enable(
            it.state(),
            it.admin.clone(),
            HeaderMap::new(),
            number("000000"),
        )
        .await;
        assert_eq!(code(early), (409, "two_factor_not_started".to_string()));
        let Json(begun) = setup(it.state(), it.admin.clone()).await.unwrap();
        let wrong = enable(
            it.state(),
            it.admin.clone(),
            HeaderMap::new(),
            number("12345"),
        )
        .await;
        assert_eq!(code(wrong), (422, "wrong_number".to_string()));
        let Json(off) = status(it.state(), it.admin.clone()).await.unwrap();
        assert_eq!((off.enabled, off.recovery_codes_left), (false, 0));

        let right = two_factor::number_in(&begun.secret, 0);
        let Json(on) = enable(
            it.state(),
            it.admin.clone(),
            HeaderMap::new(),
            number(&right),
        )
        .await
        .unwrap();
        assert_eq!(on.codes.len(), two_factor::RECOVERY_CODES);
        let Json(after) = status(it.state(), it.admin.clone()).await.unwrap();
        assert_eq!((after.enabled, after.recovery_codes_left), (true, 10));
        assert!(after.enabled_at.is_some());
        let again = setup(it.state(), it.admin.clone()).await;
        assert_eq!(code(again), (409, "two_factor_on".to_string()));
    }

    #[tokio::test]
    async fn the_number_finishes_the_login_once() {
        let it = install().await;
        let (secret, _) = it.turned_on().await;
        let cookies = it.waiting().await;
        let sessions = admin_session::Entity::find().count(&it.state.db).await;
        assert_eq!(sessions.unwrap(), 0, "the password alone opens nothing");
        let Json(open) = waiting(it.state(), cookies.clone()).await.unwrap();
        assert_eq!(open.username, "admin");

        let number = two_factor::number_in(&secret, 1);
        let (sent, Json(body)) = it.second(&cookies, &number, false).await.unwrap();
        assert!(!body.two_factor);
        assert_eq!(cookies_of(&sent), ["devup24_session", "devup24_2fa"]);
        assert_eq!(
            code(waiting(it.state(), cookies).await),
            (401, "login_over".to_string())
        );
        // Someone who saw the number cannot use it again.
        let next = it.waiting().await;
        assert_eq!(
            code(it.second(&next, &number, false).await),
            (401, "wrong_number".to_string())
        );
    }

    #[tokio::test]
    async fn a_recovery_code_works_once() {
        let it = install().await;
        let (_, codes) = it.turned_on().await;
        let cookies = it.waiting().await;
        // The app's field does not take it.
        assert_eq!(
            code(it.second(&cookies, &codes[0], false).await),
            (401, "wrong_number".to_string())
        );
        let _ = it
            .second(&cookies, &codes[0].to_uppercase(), true)
            .await
            .unwrap();
        let Json(left) = status(it.state(), it.admin.clone()).await.unwrap();
        assert_eq!(left.recovery_codes_left, 9);
        let next = it.waiting().await;
        assert_eq!(
            code(it.second(&next, &codes[0], true).await),
            (401, "wrong_recovery_code".to_string())
        );
    }

    /// The password being right again does not give new tries at the number.
    #[tokio::test]
    async fn five_wrong_tries_lock_whichever_step_they_were() {
        let it = install().await;
        let (secret, _) = it.turned_on().await;
        assert_eq!(
            it.password("wrong").await.unwrap_err().attempts_left,
            Some(4)
        );
        for left in [3, 2] {
            let cookies = it.waiting().await;
            let refused = it.second(&cookies, "x", false).await.unwrap_err();
            assert_eq!(refused.attempts_left, Some(left));
        }
        let cookies = it.waiting().await;
        let refused = it.second(&cookies, "x", true).await.unwrap_err();
        assert_eq!(refused.attempts_left, Some(1));
        let locked = (423, "login_locked".to_string());
        assert_eq!(code(it.second(&cookies, "x", false).await), locked);
        // The waiting login is gone, and the right password does not help.
        let number = two_factor::number_in(&secret, 1);
        assert_eq!(
            code(it.second(&cookies, &number, false).await),
            (401, "login_over".to_string())
        );
        assert_eq!(code(it.password(PASSWORD).await), locked);
        let notes: Vec<_> = it.notes().await.into_iter().take(3).collect();
        assert_eq!(
            notes,
            [
                (SecurityEventKind::Locked, Some("연속 5번 틀림".to_string())),
                (
                    SecurityEventKind::Failed,
                    Some("인증 번호 틀림 (5/5)".to_string())
                ),
                (
                    SecurityEventKind::Failed,
                    Some("복구 코드 틀림 (4/5)".to_string())
                ),
            ]
        );
    }

    /// Usernames nobody has, a wrong password and a wrong number all count for one address.
    #[rstest]
    #[case::one_visitor(false, (429, "address_blocked"))]
    #[case::many_behind_one_address(true, (401, "wrong_credentials"))]
    #[tokio::test]
    async fn twenty_wrong_tries_block_the_address(
        #[case] shared: bool,
        #[case] twentieth: (u16, &str),
    ) {
        let it = install().await;
        let (secret, _) = it.turned_on().await;
        let mut from = it.waiting().await;
        from.insert("x-devup24-visitor", HeaderValue::from_static("211.45.12.7"));
        if shared {
            from.insert("x-devup24-visitor-shared", HeaderValue::from_static("1"));
        }
        let sign_in = |username: &str, password: &str| {
            login(
                it.state(),
                from.clone(),
                Validated(Json(LoginRequest {
                    username: username.to_string(),
                    password: password.to_string(),
                    remember: None,
                })),
            )
        };
        let twentieth = (twentieth.0, twentieth.1.to_string());
        assert_eq!(
            code(it.second(&from, "x", false).await),
            (401, "wrong_number".to_string())
        );
        assert_eq!(
            code(sign_in("admin", "wrong").await),
            (401, "wrong_credentials".to_string())
        );
        for i in 3..20 {
            assert_eq!(
                code(sign_in(&format!("nobody{i}"), "wrong").await),
                (401, "wrong_credentials".to_string())
            );
        }
        assert_eq!(code(sign_in("nobody20", "wrong").await), twentieth);

        // Now neither the right password nor the right number is taken from there.
        let password = sign_in("admin", PASSWORD).await;
        let number = it
            .second(&from, &two_factor::number_in(&secret, 1), false)
            .await;
        if shared {
            assert!(password.is_ok() && number.is_ok());
        } else {
            assert_eq!(password.unwrap_err().retry_after_seconds, Some(600));
            assert_eq!(code(number), twentieth);
        }
        assert!(it.password(PASSWORD).await.is_ok(), "from elsewhere");
        let noted = (
            SecurityEventKind::AddressBlocked,
            Some("10분 안에 20번 틀림".to_string()),
        );
        assert_eq!(it.notes().await.contains(&noted), !shared);
    }

    /// The same answers, one after another, whether the username exists or not.
    #[tokio::test]
    async fn a_username_nobody_has_answers_like_an_account() {
        let it = install().await;
        let mut said = Vec::new();
        for username in ["admin", "nobody"] {
            let mut answers = Vec::new();
            for _ in 0..6 {
                let refused = login(
                    it.state(),
                    HeaderMap::new(),
                    Validated(Json(LoginRequest {
                        username: format!(" {username} "),
                        password: "wrong".to_string(),
                        remember: None,
                    })),
                )
                .await
                .unwrap_err();
                // A second may pass between the fifth and the sixth.
                let minutes = refused.retry_after_seconds.map(|s| (s + 59) / 60);
                answers.push((
                    refused.status,
                    refused.code,
                    refused.message,
                    refused.attempts_left,
                    minutes,
                ));
            }
            said.push(answers);
        }
        assert_eq!(said[0], said[1]);
        let left: Vec<_> = said[1].iter().map(|a| (a.0, a.3)).collect();
        let wrong = |left| (401, Some(left));
        assert_eq!(
            left,
            [
                wrong(4),
                wrong(3),
                wrong(2),
                wrong(1),
                (423, None),
                (423, None)
            ]
        );
    }

    /// SCR-02-3-2: with both, the screen shows the one that lasts longer.
    #[rstest]
    #[case::the_lock(15, (423, "login_locked"))]
    #[case::the_block(5, (429, "address_blocked"))]
    #[tokio::test]
    async fn a_lock_and_a_block_together_answer_the_longer_one(
        #[case] lock_minutes: i64,
        #[case] answer: (u16, &str),
    ) {
        let it = install().await;
        let mut am = account(&it.state, &it.admin.0)
            .await
            .unwrap()
            .into_active_model();
        am.locked_until = Set(Some(
            (Utc::now() + chrono::Duration::minutes(lock_minutes)).fixed_offset(),
        ));
        am.update(&it.state.db).await.unwrap();
        let mut from = HeaderMap::new();
        from.insert("x-devup24-visitor", HeaderValue::from_static("211.45.12.7"));
        for _ in 0..20 {
            it.state
                .address_lock
                .wrong("211.45.12.7", SIGN_IN, std::time::Instant::now());
        }
        let refused = login(
            it.state(),
            from,
            Validated(Json(LoginRequest {
                username: "admin".to_string(),
                password: PASSWORD.to_string(),
                remember: None,
            })),
        )
        .await;
        assert_eq!(code(refused), (answer.0, answer.1.to_string()));
    }

    #[tokio::test]
    async fn the_secret_is_stored_encrypted() {
        let it = install().await;
        let Json(begun) = setup(it.state(), it.admin.clone()).await.unwrap();
        let user = account(&it.state, &it.admin.0).await.unwrap();
        let pending = user.totp_pending.unwrap();
        assert!(secrets::is_sealed(&pending) && !pending.contains(&begun.secret));
        let (secret, _) = it.turned_on().await;
        let user = account(&it.state, &it.admin.0).await.unwrap();
        let stored = user.totp_secret.unwrap();
        assert!(secrets::is_sealed(&stored) && !stored.contains(&secret));
    }

    /// Another secret.key: no number is right any more, but the recovery codes are.
    #[tokio::test]
    async fn without_the_key_recovery_codes_sign_in_and_turn_it_off() {
        let it = install().await;
        let (secret, codes) = it.turned_on().await;
        let mut am = account(&it.state, &it.admin.0)
            .await
            .unwrap()
            .into_active_model();
        am.totp_secret = Set(Some("enc:v1:AAAA".to_string()));
        am.update(&it.state.db).await.unwrap();

        let cookies = it.waiting().await;
        let Json(open) = waiting(it.state(), cookies.clone()).await.unwrap();
        assert!(open.secret_lost);
        let number = two_factor::number_in(&secret, 1);
        for _ in 0..6 {
            assert_eq!(
                code(it.second(&cookies, &number, false).await),
                (409, "two_factor_secret_lost".to_string()),
                "not counted as wrong"
            );
        }
        let _ = it.second(&cookies, &codes[0], true).await.unwrap();
        let Json(shown) = status(it.state(), it.admin.clone()).await.unwrap();
        assert!(shown.enabled && shown.secret_lost);
        // The dashboard warns before anyone signs out (SCR-03-D3-3).
        let Json(warned) = warnings(it.state(), it.admin.clone()).await.unwrap();
        assert!(warned.secrets.is_some_and(|lost| lost.two_factor));
        let off = |typed: &str| {
            disable(
                it.state(),
                it.admin.clone(),
                HeaderMap::new(),
                Validated(Json(TurnOffInput {
                    password: PASSWORD.to_string(),
                    code: typed.to_string(),
                })),
            )
        };
        assert_eq!(
            code(off(&codes[0]).await),
            (401, "wrong_recovery_code".to_string()),
            "used already"
        );
        let _ = off(&codes[1]).await.unwrap();
        let Json(shown) = status(it.state(), it.admin.clone()).await.unwrap();
        assert!(!shown.enabled && !shown.secret_lost);
        let Json(warned) = warnings(it.state(), it.admin.clone()).await.unwrap();
        assert!(warned.secrets.is_none());
    }

    #[tokio::test]
    async fn another_account_throws_the_login_away() {
        let it = install().await;
        it.turned_on().await;
        let cookies = it.waiting().await;
        let (sent, _) = abandon_login(it.state(), cookies.clone()).await.unwrap();
        assert_eq!(cookies_of(&sent), ["devup24_2fa"]);
        assert_eq!(
            code(waiting(it.state(), cookies).await),
            (401, "login_over".to_string())
        );
    }

    #[rstest]
    #[case::password("wrong", true, 401, "wrong_credentials")]
    #[case::number(PASSWORD, false, 401, "wrong_number")]
    #[tokio::test]
    async fn turning_it_off_needs_both(
        #[case] password: &str,
        #[case] right_number: bool,
        #[case] status: u16,
        #[case] error: &str,
    ) {
        let it = install().await;
        let (secret, _) = it.turned_on().await;
        let off = |password: &str, number: String| {
            disable(
                it.state(),
                it.admin.clone(),
                HeaderMap::new(),
                Validated(Json(TurnOffInput {
                    password: password.to_string(),
                    code: number,
                })),
            )
        };
        let number = two_factor::number_in(&secret, 1);
        let typed = if right_number {
            number.clone()
        } else {
            "x".to_string()
        };
        assert_eq!(
            code(off(password, typed).await),
            (status, error.to_string())
        );
        let _ = off(PASSWORD, number).await.unwrap();
        let (_, Json(body)) = it.password(PASSWORD).await.unwrap();
        assert!(!body.two_factor);
    }

    #[tokio::test]
    async fn new_recovery_codes_end_the_old_ones() {
        let it = install().await;
        let (_, old) = it.turned_on().await;
        let ask = |password: &str| {
            renew(
                it.state(),
                it.admin.clone(),
                HeaderMap::new(),
                Validated(Json(PasswordInput {
                    password: password.to_string(),
                })),
            )
        };
        assert_eq!(
            code(ask("wrong").await),
            (401, "wrong_credentials".to_string())
        );
        let Json(new) = ask(PASSWORD).await.unwrap();
        let cookies = it.waiting().await;
        assert_eq!(
            code(it.second(&cookies, &old[0], true).await),
            (401, "wrong_recovery_code".to_string())
        );
        let _ = it.second(&cookies, &new.codes[0], true).await.unwrap();
    }

    #[tokio::test]
    async fn the_server_command_turns_it_off() {
        let it = install().await;
        let off = "admin 계정은 2단계 인증이 꺼져 있습니다";
        let not_yet = cli::disable_two_factor(&it.state.db, "admin").await;
        assert_eq!(not_yet.unwrap_err(), off);
        it.turned_on().await;
        let nobody = cli::disable_two_factor(&it.state.db, "nobody").await;
        assert_eq!(nobody.unwrap_err(), "nobody 계정이 없습니다");
        cli::disable_two_factor(&it.state.db, "admin")
            .await
            .unwrap();
        let (_, Json(body)) = it.password(PASSWORD).await.unwrap();
        assert!(!body.two_factor);
        assert_eq!(
            it.notes().await[1],
            (
                SecurityEventKind::TwoFactorOff,
                Some("서버 명령".to_string())
            )
        );
    }
}
