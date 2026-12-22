//! 2단계 인증 (FR-005): RFC 6238 one-time numbers, recovery codes and the QR code of 켜기.

use chrono::{DateTime, Utc};
use data_encoding::BASE32_NOPAD;
use hmac::{Hmac, KeyInit, Mac};
use qrcodegen::{QrCode, QrCodeEcc};
use sea_orm::sea_query::Expr;
use sea_orm::{
    ActiveModelTrait, ColumnTrait, Condition, ConnectionTrait, DbErr, EntityTrait, PaginatorTrait,
    QueryFilter, Set,
};
use sha1::Sha1;

use crate::auth::sha256_hex;
use crate::models::{admin_recovery_code, admin_user, login_challenge};
use crate::services::secrets::{self, Secret};

const STEP_SECONDS: i64 = 30;
/// 일회용 번호는 앞뒤 30초까지의 시간 차이를 허용한다: one step either way.
const DRIFT: i64 = 1;
const DIGITS: usize = 6;
pub const RECOVERY_CODES: usize = 10;

/// 160 bits, as RFC 4226 recommends, in the base32 authenticator apps take.
pub fn new_secret() -> String {
    let mut buf = [0u8; 20];
    getrandom::fill(&mut buf).expect("OS random source available");
    BASE32_NOPAD.encode(&buf)
}

/// The number an authenticator app shows during the 30 seconds `step`.
fn number_at(key: &[u8], step: i64) -> u32 {
    let mut mac = Hmac::<Sha1>::new_from_slice(key).expect("HMAC takes a key of any length");
    mac.update(&step.to_be_bytes());
    let hash = mac.finalize().into_bytes();
    let at = usize::from(hash[19] & 0x0f);
    let word = u32::from_be_bytes([hash[at], hash[at + 1], hash[at + 2], hash[at + 3]]);
    (word & 0x7fff_ffff) % 1_000_000
}

/// The 30 seconds the typed number belongs to; None when it is wrong, or not newer than `last`,
/// the one used before. Spaces are ignored: apps show "481 205".
pub fn matching_step(
    secret: &str,
    typed: &str,
    now: DateTime<Utc>,
    last: Option<i64>,
) -> Option<i64> {
    let digits: String = typed.chars().filter(|c| !c.is_whitespace()).collect();
    if digits.len() != DIGITS || !digits.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    let number: u32 = digits.parse().ok()?;
    let key = BASE32_NOPAD.decode(secret.as_bytes()).ok()?;
    let step = now.timestamp().div_euclid(STEP_SECONDS);
    (step - DRIFT..=step + DRIFT)
        .filter(|s| last.is_none_or(|used| *s > used))
        .find(|s| number_at(&key, *s) == number)
}

/// What the QR code holds, as authenticator apps read it.
pub fn otpauth_url(username: &str, secret: &str) -> String {
    format!("otpauth://totp/Devup24:{username}?secret={secret}&issuer=Devup24")
}

/// The QR code row by row, '1' for a dark square. The screen draws it with its own margin.
pub fn qr_rows(text: &str) -> Vec<String> {
    // Far under the 738 characters that always fit.
    let qr = QrCode::encode_text(text, QrCodeEcc::Medium).expect("the address fits a QR code");
    (0..qr.size())
        .map(|y| {
            (0..qr.size())
                .map(|x| if qr.get_module(x, y) { '1' } else { '0' })
                .collect()
        })
        .collect()
}

/// "k3f8-2pq7", without look-alikes (0/o, 1/l/i).
pub fn new_recovery_code() -> String {
    const SET: &[u8] = b"abcdefghjkmnpqrstuvwxyz23456789";
    let mut buf = [0u8; 8];
    getrandom::fill(&mut buf).expect("OS random source available");
    let text: String = buf
        .iter()
        .map(|b| char::from(SET[usize::from(*b) % SET.len()]))
        .collect();
    format!("{}-{}", &text[..4], &text[4..])
}

/// Typed with or without the hyphen, in either case.
pub fn recovery_hash(code: &str) -> String {
    let bare: String = code
        .chars()
        .filter(char::is_ascii_alphanumeric)
        .map(|c| c.to_ascii_lowercase())
        .collect();
    sha256_hex(&bare)
}

/// Ten new codes in place of the old ones, which stop working. Shown once, kept only as hashes.
pub async fn renew_recovery_codes<C: ConnectionTrait>(
    db: &C,
    admin_id: i32,
) -> Result<Vec<String>, DbErr> {
    remove_recovery_codes(db, admin_id).await?;
    let codes: Vec<String> = (0..RECOVERY_CODES).map(|_| new_recovery_code()).collect();
    for code in &codes {
        admin_recovery_code::ActiveModel {
            admin_user_id: Set(admin_id),
            code_hash: Set(recovery_hash(code)),
            ..Default::default()
        }
        .insert(db)
        .await?;
    }
    Ok(codes)
}

async fn remove_recovery_codes<C: ConnectionTrait>(db: &C, admin_id: i32) -> Result<(), DbErr> {
    admin_recovery_code::Entity::delete_many()
        .filter(admin_recovery_code::Column::AdminUserId.eq(admin_id))
        .exec(db)
        .await?;
    Ok(())
}

pub async fn recovery_codes_left<C: ConnectionTrait>(db: &C, admin_id: i32) -> Result<u64, DbErr> {
    admin_recovery_code::Entity::find()
        .filter(admin_recovery_code::Column::AdminUserId.eq(admin_id))
        .filter(admin_recovery_code::Column::UsedAt.is_null())
        .count(db)
        .await
}

/// On, but its secret was stored with another secret.key: no number can be right. The recovery
/// codes still are, since only their hashes are kept.
pub fn secret_lost(user: &admin_user::Model) -> bool {
    user.totp_secret
        .as_deref()
        .is_some_and(|stored| secrets::open(Secret::TwoFactor, stored).is_err())
}

/// Uses the number up. Of two requests that bring the same one, only the first gets true.
pub async fn spend_number<C: ConnectionTrait>(
    db: &C,
    user: &admin_user::Model,
    typed: &str,
) -> Result<bool, DbErr> {
    let step = user
        .totp_secret
        .as_deref()
        .and_then(|stored| secrets::open(Secret::TwoFactor, stored).ok())
        .and_then(|secret| matching_step(&secret, typed, Utc::now(), user.totp_last_step));
    let Some(step) = step else {
        return Ok(false);
    };
    let spent = admin_user::Entity::update_many()
        .col_expr(admin_user::Column::TotpLastStep, Expr::value(step))
        .filter(admin_user::Column::Id.eq(user.id))
        .filter(
            Condition::any()
                .add(admin_user::Column::TotpLastStep.is_null())
                .add(admin_user::Column::TotpLastStep.lt(step)),
        )
        .exec(db)
        .await?;
    Ok(spent.rows_affected == 1)
}

/// Uses a recovery code up; false when it is unknown or was used before.
pub async fn spend_recovery_code<C: ConnectionTrait>(
    db: &C,
    admin_id: i32,
    typed: &str,
) -> Result<bool, DbErr> {
    let spent = admin_recovery_code::Entity::update_many()
        .col_expr(
            admin_recovery_code::Column::UsedAt,
            Expr::value(Utc::now().fixed_offset()),
        )
        .filter(admin_recovery_code::Column::AdminUserId.eq(admin_id))
        .filter(admin_recovery_code::Column::CodeHash.eq(recovery_hash(typed)))
        .filter(admin_recovery_code::Column::UsedAt.is_null())
        .exec(db)
        .await?;
    Ok(spent.rows_affected == 1)
}

/// Logins that wait for their number start over.
pub async fn drop_challenges<C: ConnectionTrait>(db: &C, admin_id: i32) -> Result<(), DbErr> {
    login_challenge::Entity::delete_many()
        .filter(login_challenge::Column::AdminUserId.eq(admin_id))
        .exec(db)
        .await?;
    Ok(())
}

/// Off again: the password alone signs in, and the old secret and codes are gone.
pub async fn turn_off<C: ConnectionTrait>(db: &C, admin_id: i32) -> Result<(), DbErr> {
    admin_user::ActiveModel {
        id: Set(admin_id),
        totp_secret: Set(None),
        totp_pending: Set(None),
        totp_enabled_at: Set(None),
        totp_last_step: Set(None),
        ..Default::default()
    }
    .update(db)
    .await?;
    remove_recovery_codes(db, admin_id).await?;
    drop_challenges(db, admin_id).await
}

/// The number an authenticator app with this secret shows `steps` × 30 seconds from now.
#[cfg(test)]
pub fn number_in(secret: &str, steps: i64) -> String {
    let key = BASE32_NOPAD
        .decode(secret.as_bytes())
        .expect("a base32 secret");
    let step = Utc::now().timestamp().div_euclid(STEP_SECONDS) + steps;
    format!("{:06}", number_at(&key, step))
}

#[cfg(test)]
mod tests {
    use super::*;
    use rstest::rstest;

    /// RFC 6238, appendix B: the SHA-1 key "12345678901234567890".
    const RFC: &str = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";

    fn at(seconds: i64) -> DateTime<Utc> {
        DateTime::from_timestamp(seconds, 0).expect("in range")
    }

    #[rstest]
    #[case(59, "287082")]
    #[case(1_111_111_109, "081804")]
    #[case(1_111_111_111, "050471")]
    #[case(1_234_567_890, "005924")]
    #[case(2_000_000_000, "279037")]
    #[case(20_000_000_000, "353130")]
    fn numbers_are_those_of_rfc_6238(#[case] seconds: i64, #[case] number: &str) {
        assert_eq!(
            matching_step(RFC, number, at(seconds), None),
            Some(seconds / 30)
        );
    }

    /// 287082 is the number of 30 to 59 seconds.
    #[rstest]
    #[case::one_step_early(29, Some(1))]
    #[case::first_second(30, Some(1))]
    #[case::one_step_late(89, Some(1))]
    #[case::two_steps_late(90, None)]
    fn a_number_is_taken_30_seconds_either_way(#[case] now: i64, #[case] step: Option<i64>) {
        assert_eq!(matching_step(RFC, "287082", at(now), None), step);
    }

    #[rstest]
    #[case::never_used(None, Some(1))]
    #[case::an_older_one_used(Some(0), Some(1))]
    #[case::used_already(Some(1), None)]
    #[case::a_newer_one_used(Some(2), None)]
    fn a_number_works_once(#[case] last: Option<i64>, #[case] step: Option<i64>) {
        assert_eq!(matching_step(RFC, "287082", at(59), last), step);
    }

    #[rstest]
    #[case::as_apps_show_it("287 082", true)]
    #[case::wrong("287083", false)]
    #[case::short("28708", false)]
    #[case::long("2870820", false)]
    #[case::letters("28708a", false)]
    #[case::a_sign("+87082", false)]
    #[case::empty("", false)]
    fn typed_numbers(#[case] typed: &str, #[case] right: bool) {
        assert_eq!(matching_step(RFC, typed, at(59), None).is_some(), right);
    }

    #[test]
    fn secrets_are_160_random_bits() {
        let secret = new_secret();
        let key = BASE32_NOPAD
            .decode(secret.as_bytes())
            .expect("a base32 secret");
        assert_eq!((secret.len(), key.len()), (32, 20));
        assert_ne!(secret, new_secret());
    }

    #[rstest]
    #[case::as_shown("k3f8-2pq7", true)]
    #[case::no_hyphen("k3f82pq7", true)]
    #[case::capitals_and_spaces(" K3F8 2PQ7 ", true)]
    #[case::another("k3f8-2pq8", false)]
    fn recovery_codes_forgive_how_they_are_typed(#[case] typed: &str, #[case] same: bool) {
        assert_eq!(recovery_hash(typed) == recovery_hash("k3f8-2pq7"), same);
    }

    #[test]
    fn recovery_codes_have_no_look_alikes() {
        let code = new_recovery_code();
        assert_eq!((code.len(), code.find('-')), (9, Some(4)));
        assert!(!code.contains(['0', 'o', '1', 'l', 'i']));
        assert_ne!(code, new_recovery_code());
    }

    #[test]
    fn the_qr_code_is_square_with_its_corner_marks() {
        let rows = qr_rows(&otpauth_url("admin", RFC));
        assert!(rows.iter().all(|r| r.len() == rows.len()));
        // The finder pattern of the top left corner.
        assert!(rows[0].starts_with("11111110"));
        assert!(rows[1].starts_with("10000010"));
    }
}
