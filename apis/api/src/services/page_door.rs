//! 비공개 상태 페이지 (FR-036): who may see one, and the visitors' password.

use std::time::{Duration as StdDuration, Instant};

use chrono::{DateTime, Duration, Utc};
use data_encoding::BASE64URL_NOPAD;
use sea_orm::{DatabaseConnection, DbErr};
use serde::Serialize;
use vespera::Schema;
use vespera::axum::http::{HeaderMap, HeaderValue};

use crate::auth;
use crate::models::status_page;
use crate::services::address_lock::{AddressLock, Limit};
use crate::services::login_log;
use crate::services::secrets::{self, Secret};

pub const MIN_PASSWORD_CHARS: usize = 8;
/// 같은 브라우저에서 7일 동안 다시 묻지 않습니다.
pub const OPEN_DAYS: i64 = 7;
/// 같은 접속 주소에서 10분 안에 10번 틀리면 10분 동안 막습니다.
const ONE_ADDRESS: Limit = Limit {
    max: 10,
    window: StdDuration::from_secs(600),
};
/// 접속자를 구별할 수 없으면 1분에 30번 넘게 틀릴 때 1분 동안 받지 않습니다 (유진 12/22): a few wrong ones
/// by anybody must not close the page to all.
const WHOLE_PAGE: Limit = Limit {
    max: 31,
    window: StdDuration::from_secs(60),
};

/// Whose wrong ones they were: what the screen says of the block (SCR-09-5-3, 09-5-4).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub enum BlockKind {
    Address,
    Page,
}

/// No password is taken for this long. Those let in before still see the page.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct Block {
    pub kind: BlockKind,
    pub seconds: i64,
}

fn cookie_name(page_id: i32) -> String {
    format!("devup24_page_{page_id}")
}

/// What the cookie says, sealed with this install's key. The hash has a salt of its own, so a new
/// password, even the same one typed again, closes every browser let in before.
fn pass(page_id: i32, password_hash: &str, until: i64) -> String {
    format!("{page_id}:{until}:{}", auth::sha256_hex(password_hash))
}

/// The cookie of a browser that gave the right password.
pub fn cookie(page_id: i32, password_hash: &str, now: DateTime<Utc>, secure: bool) -> HeaderValue {
    let length = Duration::days(OPEN_DAYS);
    let until = (now + length).timestamp();
    let sealed = secrets::seal(Secret::PagePass, &pass(page_id, password_hash, until));
    // Letters, digits, - and _ only: the screens' server passes cookies on percent-encoded.
    let value = BASE64URL_NOPAD.encode(sealed.as_bytes());
    auth::cookie(
        &cookie_name(page_id),
        &value,
        Some(length.num_seconds()),
        secure,
    )
}

/// Whether the browser gave the password of now within the last seven days.
fn let_in(page: &status_page::Model, headers: &HeaderMap, now: DateTime<Utc>) -> bool {
    let read = || {
        let hash = page.password_hash.as_deref()?;
        let value = auth::cookie_value(headers, &cookie_name(page.id))?;
        let sealed = String::from_utf8(BASE64URL_NOPAD.decode(value.as_bytes()).ok()?).ok()?;
        // Text that was never sealed reads as it is: anybody could write that.
        let said = secrets::is_sealed(&sealed)
            .then(|| secrets::open(Secret::PagePass, &sealed).ok())
            .flatten()?;
        let until: i64 = said.split(':').nth(1)?.parse().ok()?;
        Some(until > now.timestamp() && said == pass(page.id, hash, until))
    };
    read().unwrap_or(false)
}

/// 비공개, and nothing to open it with: a 설정 파일 came without its password (FR-042). It is not opened
/// to everybody; until there is one it is no address to visitors.
pub fn no_password(page: &status_page::Model) -> bool {
    page.is_private == Some(true) && page.password_hash.is_none()
}

/// Everybody sees a public page; a 비공개 one, those let in and the admins.
pub async fn may_see(
    db: &DatabaseConnection,
    page: &status_page::Model,
    headers: &HeaderMap,
    now: DateTime<Utc>,
) -> Result<bool, DbErr> {
    Ok(page.is_private != Some(true)
        || let_in(page, headers, now)
        || auth::signed_in(db, headers).await?.is_some())
}

/// Wrong ones are counted for each page: one closed to an address leaves its others open.
fn counted_as(page_id: i32, headers: &HeaderMap) -> (String, BlockKind, Limit) {
    match login_log::one_visitor(headers) {
        Some(address) => (
            format!("{page_id} {address}"),
            BlockKind::Address,
            ONE_ADDRESS,
        ),
        None => (page_id.to_string(), BlockKind::Page, WHOLE_PAGE),
    }
}

/// None: a password may be tried.
pub fn blocked(lock: &AddressLock, page_id: i32, headers: &HeaderMap) -> Option<Block> {
    let (who, kind, _) = counted_as(page_id, headers);
    let seconds = lock.blocked(&who, Instant::now())?;
    Some(Block { kind, seconds })
}

/// One more wrong password. The block that begins when it was one too many.
pub fn wrong(lock: &AddressLock, page: &status_page::Model, headers: &HeaderMap) -> Option<Block> {
    let (who, kind, limit) = counted_as(page.id, headers);
    if !lock.wrong(&who, limit, Instant::now()) {
        return None;
    }
    let seconds = limit.window.as_secs() as i64;
    say!(
        "[비공개] /status/{}: 비밀번호를 {}번 틀려 {}분 동안 받지 않습니다 (접속 주소: {}).",
        page.slug,
        limit.max,
        seconds / 60,
        match login_log::one_visitor(headers) {
            Some(address) => login_log::masked(&address),
            None => "구별할 수 없음".to_string(),
        }
    );
    Some(Block { kind, seconds })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::auth::SessionLength;
    use crate::error::ApiError;
    use crate::models::{admin_user, status_page};
    use crate::routes::api::public::{self, DoorInput, PublicQuery};
    use crate::routes::api::status_pages::{self, PageVisibilityInput};
    use crate::services::summaries::testing;
    use crate::utils::AppState;
    use rstest::rstest;
    use sea_orm::{ActiveModelTrait, EntityTrait, IntoActiveModel, Set};
    use vespera::Validated;
    use vespera::axum::Json;
    use vespera::axum::extract::{Path, Query, State};
    use vespera::axum::http::header;

    const PASSWORD: &str = "사내 상태 2026";
    const HERE: &str = "211.45.12.7";

    struct Install {
        state: AppState,
        page: i32,
    }

    /// A 비공개 page at /status/internal, opened with PASSWORD.
    async fn install() -> Install {
        let state = testing::state().await;
        let customer_id = testing::monitor(&state.db).await.customer_id;
        let it = Install {
            page: page(&state, customer_id, "internal").await,
            state,
        };
        it.set(true, Some(PASSWORD)).await.unwrap();
        it
    }

    async fn page(state: &AppState, customer_id: i32, slug: &str) -> i32 {
        status_page::ActiveModel {
            customer_id: Set(customer_id),
            slug: Set(slug.to_string()),
            title: Set("사내 시스템 상태".to_string()),
            description: Set(Some("사내 서버 12대".to_string())),
            footer: Set(Some("문의: support@devfive.kr".to_string())),
            is_published: Set(true),
            created_at: Set(Utc::now().fixed_offset()),
            ..Default::default()
        }
        .insert(&state.db)
        .await
        .unwrap()
        .id
    }

    /// A visitor at this address; None: one who cannot be told apart.
    fn from(address: Option<&str>) -> HeaderMap {
        let mut headers = HeaderMap::new();
        headers.insert(
            "x-devup24-visitor",
            HeaderValue::from_str(address.unwrap_or("172.17.0.1")).unwrap(),
        );
        if address.is_none() {
            headers.insert("x-devup24-visitor-shared", HeaderValue::from_static("1"));
        }
        headers
    }

    /// The next request of a browser that was given this cookie.
    fn with(set_cookie: &HeaderValue) -> HeaderMap {
        let pair = set_cookie.to_str().unwrap().split(';').next().unwrap();
        let mut headers = from(Some(HERE));
        headers.insert(header::COOKIE, HeaderValue::from_str(pair).unwrap());
        headers
    }

    impl Install {
        async fn set(&self, private: bool, password: Option<&str>) -> Result<bool, ApiError> {
            let Json(v) = status_pages::set_visibility(
                State(self.state.clone()),
                Path(self.page),
                HeaderMap::new(),
                Validated(Json(PageVisibilityInput {
                    is_published: true,
                    domain: None,
                    is_private: private,
                    password: password.map(str::to_string),
                    powered_by: true,
                })),
            )
            .await?;
            Ok(v.has_password)
        }

        async fn row(&self) -> status_page::Model {
            status_page::Entity::find_by_id(self.page)
                .one(&self.state.db)
                .await
                .unwrap()
                .unwrap()
        }

        /// The status and code of the answer to someone opening the page.
        async fn seen(&self, headers: HeaderMap) -> (u16, String) {
            let answer = public::status_page(
                State(self.state.clone()),
                Path("internal".to_string()),
                Query(PublicQuery {
                    offset_minutes: None,
                }),
                headers,
            )
            .await;
            answer.map_or_else(|e| (e.status, e.code), |_| (200, String::new()))
        }

        async fn give(&self, password: &str, headers: HeaderMap) -> Result<HeaderMap, ApiError> {
            public::open_door(
                State(self.state.clone()),
                Path("internal".to_string()),
                headers,
                Validated(Json(DoorInput {
                    password: password.to_string(),
                })),
            )
            .await
            .map(|(headers, _)| headers)
        }

        async fn let_in(&self) -> HeaderMap {
            let out = self.give(PASSWORD, from(Some(HERE))).await.unwrap();
            with(&out[header::SET_COOKIE])
        }
    }

    fn refused() -> (u16, String) {
        (401, "password_needed".to_string())
    }

    fn open() -> (u16, String) {
        (200, String::new())
    }

    #[tokio::test]
    async fn the_password_opens_the_page_to_that_browser() {
        let it = install().await;
        assert_eq!(it.seen(from(Some(HERE))).await, refused());
        let wrong = it.give("사내 상태 2025", from(Some(HERE))).await;
        assert_eq!(wrong.unwrap_err().code, "wrong_password");
        assert_eq!(it.seen(it.let_in().await).await, open());
        assert_eq!(it.seen(from(Some(HERE))).await, refused());
    }

    /// The screens' server passes cookies on percent-encoded.
    #[tokio::test]
    async fn the_cookie_needs_no_encoding() {
        let it = install().await;
        let out = it.give(PASSWORD, from(Some(HERE))).await.unwrap();
        let cookie = out[header::SET_COOKIE].to_str().unwrap();
        let (pair, rest) = cookie.split_once(';').unwrap();
        let value = pair.strip_prefix(&format!("devup24_page_{}=", it.page));
        assert!(
            value
                .unwrap()
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || b"-_".contains(&b))
        );
        assert_eq!(rest, " Path=/; HttpOnly; SameSite=Lax; Max-Age=604800");
    }

    #[rstest]
    #[case::at_once(0, true)]
    #[case::a_second_left(7 * 86_400 - 1, true)]
    #[case::seven_days(7 * 86_400, false)]
    #[tokio::test]
    async fn it_stays_open_for_seven_days(#[case] seconds: i64, #[case] still: bool) {
        let it = install().await;
        let page = it.row().await;
        let now = Utc::now();
        let given = with(&cookie(
            page.id,
            page.password_hash.as_deref().unwrap(),
            now,
            false,
        ));
        let later = now + Duration::seconds(seconds);
        assert_eq!(
            may_see(&it.state.db, &page, &given, later).await.unwrap(),
            still
        );
    }

    #[rstest]
    #[case::another_one(true, Some("새 비밀번호 1234"), refused())]
    #[case::the_same_typed_again(true, Some(PASSWORD), refused())]
    #[case::kept(true, None, open())]
    #[case::kept_when_empty(true, Some(""), open())]
    #[tokio::test]
    async fn a_new_password_asks_everyone_again(
        #[case] private: bool,
        #[case] password: Option<&str>,
        #[case] then: (u16, String),
    ) {
        let it = install().await;
        let browser = it.let_in().await;
        it.set(private, password).await.unwrap();
        assert_eq!(it.seen(browser).await, then);
    }

    enum Made {
        OfAnotherPage,
        NeverSealed,
        SealedAsSomethingElse,
        Nonsense,
    }

    #[rstest]
    #[case::of_another_page(Made::OfAnotherPage)]
    #[case::never_sealed(Made::NeverSealed)]
    #[case::sealed_as_something_else(Made::SealedAsSomethingElse)]
    #[case::nonsense(Made::Nonsense)]
    #[tokio::test]
    async fn a_made_up_cookie_opens_nothing(#[case] made: Made) {
        let it = install().await;
        let hash = it.row().await.password_hash.unwrap();
        let until = Utc::now().timestamp() + 60;
        let said = |page| pass(page, &hash, until);
        let value = match made {
            Made::OfAnotherPage => secrets::seal(Secret::PagePass, &said(it.page + 1)),
            Made::NeverSealed => said(it.page),
            Made::SealedAsSomethingElse => secrets::seal(Secret::Webhook, &said(it.page)),
            Made::Nonsense => "enc:v1:AAAA".to_string(),
        };
        let cookie = auth::cookie(
            &cookie_name(it.page),
            &BASE64URL_NOPAD.encode(value.as_bytes()),
            None,
            false,
        );
        assert_eq!(it.seen(with(&cookie)).await, refused());
    }

    /// FR-036: "로그아웃 상태로 열면 비밀번호 화면".
    #[tokio::test]
    async fn an_admin_sees_it_while_signed_in() {
        let it = install().await;
        let admin = admin_user::ActiveModel {
            username: Set("admin".to_string()),
            password_hash: Set("x".to_string()),
            failed_login_count: Set(0),
            created_at: Set(Utc::now().fixed_offset()),
            ..Default::default()
        }
        .insert(&it.state.db)
        .await
        .unwrap();
        let token = auth::create_session(&it.state.db, admin.id, None, SessionLength::Browser)
            .await
            .unwrap();
        let signed_in = with(&auth::session_cookie(&token, false, SessionLength::Browser));
        assert_eq!(it.seen(signed_in.clone()).await, open());
        admin
            .into_active_model()
            .delete(&it.state.db)
            .await
            .unwrap();
        assert_eq!(it.seen(signed_in).await, refused());
    }

    #[rstest]
    #[case::one_visitor(Some(HERE), 10, "page_blocked", BlockKind::Address, 600)]
    #[case::not_told_apart(None, 31, "page_busy", BlockKind::Page, 60)]
    #[tokio::test]
    async fn too_many_wrong_ones_stop_the_tries(
        #[case] address: Option<&str>,
        #[case] max: usize,
        #[case] code: &str,
        #[case] kind: BlockKind,
        #[case] seconds: i64,
    ) {
        let it = install().await;
        let row = it.row().await;
        for _ in 0..max - 1 {
            assert_eq!(wrong(&it.state.page_lock, &row, &from(address)), None);
        }
        let before = it.let_in().await;
        let last = it.give("아니에요", from(address)).await.unwrap_err();
        assert_eq!((last.status, last.code.as_str()), (429, code));
        assert_eq!(last.retry_after_seconds, Some(seconds));
        // Not even the right one is taken now, and a reload still says so.
        let right = it.give(PASSWORD, from(address)).await.unwrap_err();
        assert_eq!(right.code, code);
        let Json(door) = public::door(
            State(it.state.clone()),
            Path("internal".to_string()),
            from(address),
        )
        .await
        .unwrap();
        let block = door.block.unwrap();
        assert_eq!(block.kind, kind);
        assert!((seconds - 5..=seconds).contains(&block.seconds));
        // Those let in go on, and so do others and this one at another page.
        assert_eq!(it.seen(before).await, open());
        assert!(it.give(PASSWORD, from(Some("211.45.12.8"))).await.is_ok());
        assert_eq!(
            blocked(&it.state.page_lock, it.page + 1, &from(address)),
            None
        );
    }

    /// 로고와 제목만 보이고 내용은 숨깁니다.
    #[tokio::test]
    async fn the_door_tells_nothing_of_the_state() {
        let it = install().await;
        let Json(door) = public::door(
            State(it.state.clone()),
            Path("internal".to_string()),
            from(Some(HERE)),
        )
        .await
        .unwrap();
        assert_eq!(
            serde_json::to_value(door).unwrap(),
            serde_json::json!({
                "title": "사내 시스템 상태",
                "logoUrl": null,
                "logoAlt": null,
                "footer": "문의: support@devfive.kr",
                "poweredBy": true,
                "language": "ko",
                "block": null,
            })
        );
    }

    #[rstest]
    #[case::seven(true, Some("1234567"), Err("8자 이상 넣어 주세요"))]
    #[case::seven_in_korean(true, Some("일곱글자입니다"), Err("8자 이상 넣어 주세요"))]
    #[case::eight(true, Some("12345678"), Ok(true))]
    #[case::none_yet(true, None, Err("비밀번호를 넣어 주세요"))]
    #[case::empty(true, Some(""), Err("비밀번호를 넣어 주세요"))]
    #[case::public(false, None, Ok(false))]
    // Its box is not on the screen then.
    #[case::public_reads_no_password(false, Some("1234"), Ok(false))]
    #[tokio::test]
    async fn a_private_page_needs_a_password(
        #[case] private: bool,
        #[case] password: Option<&str>,
        #[case] saved: Result<bool, &str>,
    ) {
        let it = install().await;
        let mut am = it.row().await.into_active_model();
        am.is_private = Set(None);
        am.password_hash = Set(None);
        am.update(&it.state.db).await.unwrap();
        let answer = it.set(private, password).await.map_err(|e| e.message);
        assert_eq!(answer, saved.map_err(str::to_string));
        assert_eq!(
            it.row().await.is_private,
            saved.is_ok().then_some(private),
            "a refused one changes nothing"
        );
    }

    /// Off, it opens to all and its password is gone (하린 12/22): a browser let in before is asked too.
    #[tokio::test]
    async fn a_page_made_public_forgets_its_password() {
        let it = install().await;
        let browser = it.let_in().await;
        assert!(!it.set(false, None).await.unwrap());
        assert_eq!(it.seen(from(Some(HERE))).await, open());
        // The form was still open: nothing to check, no cookie to give.
        let out = it.give("아무거나", from(Some(HERE))).await.unwrap();
        assert!(out.is_empty());
        let again = it.set(true, None).await.unwrap_err();
        assert_eq!(again.message, "비밀번호를 넣어 주세요");
        assert!(it.set(true, Some(PASSWORD)).await.unwrap());
        assert_eq!(it.seen(browser).await, refused());
        assert_eq!(it.seen(it.let_in().await).await, open());
    }

    #[tokio::test]
    async fn the_password_is_never_kept_as_typed() {
        let it = install().await;
        let hash = it.row().await.password_hash.unwrap();
        assert!(hash.starts_with("$argon2id$") && !hash.contains(PASSWORD));
        let Json(told) = status_pages::visibility(State(it.state.clone()), Path(it.page))
            .await
            .unwrap();
        assert_eq!(
            serde_json::to_value(told).unwrap(),
            serde_json::json!({
                "isPublished": true,
                "activeNoticeCount": 0,
                "isPrivate": true,
                "hasPassword": true,
                "poweredBy": true,
                "domain": null,
                "wanted": null,
            })
        );
    }
}
