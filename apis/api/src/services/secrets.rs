//! Secrets at rest (NFR-004): the mail password, webhook addresses and the header values of
//! monitors are stored encrypted (AES-256-GCM), with the key outside the database: DEVUP24_SECRET_KEY,
//! or secret.key in the data folder, made at the first start. A copy of the database alone shows
//! none of them; a backup needs both files.

use std::io::{ErrorKind, Read, Write};
use std::path::Path;
use std::sync::OnceLock;

use aws_lc_rs::aead::{AES_256_GCM, Aad, LessSafeKey, NONCE_LEN, Nonce, UnboundKey};
use base64::Engine;
use base64::engine::general_purpose::STANDARD as BASE64;
use sea_orm::{
    ActiveModelTrait, ColumnTrait, ConnectionTrait, DatabaseConnection, DbBackend, DbErr,
    EntityTrait, IntoActiveModel, QueryFilter, Set, TransactionTrait,
};
use serde_json::Value;

use crate::models::{admin_user, monitor, notification_channel, notification_log};
use crate::notify::without_address;
use crate::services::settings::{self, SMTP_KEY, SmtpSettings};
use crate::services::{headers, two_factor};

pub const KEY_FILE: &str = "secret.key";
const KEY_ENV: &str = "DEVUP24_SECRET_KEY";
/// Marks a sealed value; anything else was stored before v0.2 and is read as it is.
const SEALED: &str = "enc:v1:";

/// What a value is, sealed in with it: one put in another's place does not open.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Secret {
    MailPassword,
    Webhook,
    /// 네이버웍스 (FR-026): of the app, and its service account's .key file.
    WorksClient,
    WorksKey,
    Header,
    /// What the authenticator app was given (FR-005).
    TwoFactor,
    /// The cookie of a browser let into a 비공개 상태 페이지 (FR-036).
    PagePass,
    /// What this server answers when asked by a 자체 도메인 (FR-035).
    DomainProof,
    /// What a key was told of a request with an Idempotency-Key (FR-039).
    ApiAnswer,
}

impl Secret {
    const fn label(self) -> &'static [u8] {
        match self {
            Self::MailPassword => b"mail-password",
            Self::Webhook => b"webhook",
            Self::WorksClient => b"naver-works-client-secret",
            Self::WorksKey => b"naver-works-private-key",
            Self::Header => b"header",
            Self::TwoFactor => b"two-factor",
            Self::PagePass => b"page-pass",
            Self::DomainProof => b"domain-proof",
            Self::ApiAnswer => b"api-answer",
        }
    }
}

/// Sealed with another key, or damaged: it has to be typed again.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Unreadable;

static KEY: OnceLock<LessSafeKey> = OnceLock::new();

fn key_of(bytes: &[u8]) -> Result<LessSafeKey, String> {
    UnboundKey::new(&AES_256_GCM, bytes)
        .map(LessSafeKey::new)
        .map_err(|_| "열쇠는 32바이트를 base64로 적은 값이어야 합니다".to_string())
}

fn random<const N: usize>() -> [u8; N] {
    let mut bytes = [0; N];
    getrandom::fill(&mut bytes).expect("the system's random source must work");
    bytes
}

/// 128 random bits, for a name that nothing else has.
pub fn random_hex() -> String {
    random::<16>().iter().map(|b| format!("{b:02x}")).collect()
}

fn key() -> &'static LessSafeKey {
    KEY.get_or_init(|| {
        // Tests and the 체험판 keep nothing, so a key of their own will do.
        if cfg!(any(test, feature = "demo")) {
            key_of(&random::<32>()).expect("32 bytes")
        } else {
            unreachable!("the key is loaded before anything is read")
        }
    })
}

fn decode(text: &str) -> Result<LessSafeKey, String> {
    let bytes = BASE64
        .decode(text.trim())
        .map_err(|_| "열쇠를 읽지 못했습니다(base64가 아닙니다)".to_string())?;
    key_of(&bytes)
}

/// The key of this install, made when there is none yet. Only the server calls it: a command run
/// by another user would leave a file the server cannot read.
fn load(from_env: Option<&str>, data_dir: &Path) -> Result<LessSafeKey, String> {
    if let Some(text) = from_env.filter(|t| !t.trim().is_empty()) {
        return decode(text).map_err(|e| format!("{KEY_ENV}: {e}"));
    }
    let path = data_dir.join(KEY_FILE);
    let failed = |e: std::io::Error| format!("{}: {e}", path.display());
    std::fs::create_dir_all(data_dir).map_err(failed)?;
    let mut options = std::fs::OpenOptions::new();
    options.write(true).create_new(true);
    #[cfg(unix)]
    std::os::unix::fs::OpenOptionsExt::mode(&mut options, 0o600);
    match options.open(&path) {
        Ok(mut file) => {
            let bytes = random::<32>();
            file.write_all(format!("{}\n", BASE64.encode(bytes)).as_bytes())
                .and_then(|()| file.sync_all())
                .map_err(failed)?;
            key_of(&bytes)
        }
        Err(e) if e.kind() == ErrorKind::AlreadyExists => {
            let mut text = String::new();
            std::fs::File::open(&path)
                .and_then(|mut f| f.read_to_string(&mut text))
                .map_err(failed)?;
            decode(&text).map_err(|e| format!("{}: {e}", path.display()))
        }
        Err(e) => Err(failed(e)),
    }
}

pub fn init(data_dir: &Path) -> Result<(), String> {
    let key = load(std::env::var(KEY_ENV).ok().as_deref(), data_dir)?;
    let _ = KEY.set(key);
    Ok(())
}

fn seal_with(key: &LessSafeKey, what: Secret, text: &str) -> String {
    let nonce = random::<NONCE_LEN>();
    let mut sealed = text.as_bytes().to_vec();
    key.seal_in_place_append_tag(
        Nonce::assume_unique_for_key(nonce),
        Aad::from(what.label()),
        &mut sealed,
    )
    .expect("a short text always fits");
    format!("{SEALED}{}", BASE64.encode([&nonce[..], &sealed].concat()))
}

fn open_with(key: &LessSafeKey, what: Secret, stored: &str) -> Result<String, Unreadable> {
    let Some(sealed) = stored.strip_prefix(SEALED) else {
        return Ok(stored.to_string());
    };
    let bytes = BASE64.decode(sealed).map_err(|_| Unreadable)?;
    let (nonce, rest) = bytes.split_at_checked(NONCE_LEN).ok_or(Unreadable)?;
    let nonce = Nonce::try_assume_unique_for_key(nonce).map_err(|_| Unreadable)?;
    let mut rest = rest.to_vec();
    let text = key
        .open_in_place(nonce, Aad::from(what.label()), &mut rest)
        .map_err(|_| Unreadable)?;
    String::from_utf8(text.to_vec()).map_err(|_| Unreadable)
}

pub fn is_sealed(stored: &str) -> bool {
    stored.starts_with(SEALED)
}

/// In place of a secret that a 설정 파일 came without (FR-042). It stands as a sealed one that does not
/// open, so whatever stops at a lost one stops at it too, an earlier version included.
pub const EMPTY: &str = SEALED;

pub fn is_empty(stored: &str) -> bool {
    stored == EMPTY
}

pub fn seal(what: Secret, text: &str) -> String {
    seal_with(key(), what, text)
}

pub fn open(what: Secret, stored: &str) -> Result<String, Unreadable> {
    open_with(key(), what, stored)
}

/// What a start found among the stored values.
#[derive(Debug, Default, PartialEq, Eq)]
pub struct Stored {
    /// Stored before v0.2 as they were typed; sealed now.
    pub sealed: usize,
    /// Failed sends whose record had the webhook address in it; taken out now.
    pub cleared: usize,
    /// Whose secret this key does not open, for the log.
    pub unreadable: Vec<String>,
}

impl Stored {
    /// Seals a value still in the clear. Returns whether it changed.
    fn check(&mut self, what: Secret, value: &mut Value, whose: &str) -> bool {
        let Some(text) = value.as_str().filter(|t| !t.is_empty()) else {
            return false;
        };
        // A header keeps its 인증 방식 readable, so it has its own way in and out.
        let header = what == Secret::Header;
        // One left empty is no sign of another key: the dashboard asks for it.
        let (sealed, opens) = if header {
            (
                headers::is_sealed(text),
                headers::is_empty(text) || headers::open_value(text).is_ok(),
            )
        } else {
            (is_sealed(text), is_empty(text) || open(what, text).is_ok())
        };
        if !sealed {
            *value = Value::String(if header {
                headers::seal_value(text)
            } else {
                seal(what, text)
            });
            self.sealed += 1;
            return true;
        }
        // Once, however many of its headers are lost.
        if !opens && self.unreadable.last().is_none_or(|last| last != whose) {
            self.unreadable.push(whose.to_string());
        }
        false
    }
}

/// Seals what earlier versions stored in the clear, and looks whether the rest opens.
pub async fn seal_stored(db: &DatabaseConnection) -> Result<Stored, DbErr> {
    let mut found = Stored::default();
    let txn = db.begin().await?;
    for c in notification_channel::Entity::find().all(&txn).await? {
        let mut config = c.config.clone();
        let whose = format!("알림 채널 ‘{}’", c.name);
        let mut changed = false;
        for (name, what) in [
            ("webhookUrl", Secret::Webhook),
            ("clientSecret", Secret::WorksClient),
            ("privateKey", Secret::WorksKey),
        ] {
            if let Some(value) = config.get_mut(name) {
                changed |= found.check(what, value, &whose);
            }
        }
        for value in config["requestHeaders"]
            .as_object_mut()
            .into_iter()
            .flat_map(|h| h.values_mut())
        {
            changed |= found.check(Secret::Header, value, &whose);
        }
        if changed {
            let mut am = c.into_active_model();
            am.config = Set(config);
            am.update(&txn).await?;
        }
    }
    for m in monitor::Entity::find().all(&txn).await? {
        let Some(Value::Object(mut headers)) = m.request_headers.clone() else {
            continue;
        };
        let whose = format!("감시 대상 ‘{}’", m.name);
        let mut changed = false;
        for value in headers.values_mut() {
            changed |= found.check(Secret::Header, value, &whose);
        }
        if changed {
            let mut am = m.into_active_model();
            am.request_headers = Set(Some(Value::Object(headers)));
            am.update(&txn).await?;
        }
    }
    let smtp: Option<SmtpSettings> = settings::get(&txn, SMTP_KEY).await?;
    if let Some(mut smtp) = smtp
        && let Some(password) = smtp.password.take()
    {
        let mut value = Value::String(password);
        if found.check(Secret::MailPassword, &mut value, "메일 서버") {
            smtp.password = value.as_str().map(str::to_string);
            settings::put(&txn, SMTP_KEY, &smtp).await?;
        }
    }
    let failed = notification_log::Entity::find()
        .filter(notification_log::Column::Error.contains(" for url ("))
        .all(&txn)
        .await?;
    for log in failed {
        let Some(left) = log.error.as_deref().and_then(without_address) else {
            continue;
        };
        let mut am = log.into_active_model();
        am.error = Set(Some(left));
        am.update(&txn).await?;
        found.cleared += 1;
    }
    for u in admin_user::Entity::find().all(&txn).await? {
        if two_factor::secret_lost(&u) {
            found
                .unreadable
                .push(format!("‘{}’ 계정 2단계 인증", u.username));
        }
    }
    txn.commit().await?;
    // SQLite leaves the old text in the file's free space until it is written again.
    if found.sealed + found.cleared > 0 && db.get_database_backend() == DbBackend::Sqlite {
        for step in ["VACUUM", "PRAGMA wal_checkpoint(TRUNCATE)"] {
            db.execute_unprepared(step).await?;
        }
    }
    Ok(found)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::notification_channel::NotificationKind;
    use crate::models::notification_log::NotificationEvent;
    use crate::services::summaries::testing;
    use rstest::rstest;
    use serde_json::json;

    const URL: &str = "https://hooks.slack.com/services/T0/B0/s3cret";

    #[rstest]
    #[case::mail_password(Secret::MailPassword)]
    #[case::webhook(Secret::Webhook)]
    #[case::header(Secret::Header)]
    #[case::two_factor(Secret::TwoFactor)]
    #[case::page_pass(Secret::PagePass)]
    #[case::domain_proof(Secret::DomainProof)]
    fn what_is_sealed_opens_again_and_shows_nothing(#[case] what: Secret) {
        let sealed = seal(what, "s3cret 비밀");
        assert!(sealed.starts_with(SEALED) && !sealed.contains("s3cret"));
        assert_ne!(sealed, seal(what, "s3cret 비밀"), "a new nonce every time");
        assert_eq!(open(what, &sealed).as_deref(), Ok("s3cret 비밀"));
    }

    #[rstest]
    #[case::stored_before_v0_2("s3cret".to_string(), Ok("s3cret".to_string()))]
    #[case::another_place(seal(Secret::MailPassword, "s3cret"), Err(Unreadable))]
    #[case::another_key(seal_with(&key_of(&[7; 32]).unwrap(), Secret::Webhook, "s3cret"), Err(Unreadable))]
    #[case::cut(seal(Secret::Webhook, "s3cret")[..30].to_string(), Err(Unreadable))]
    #[case::too_short(format!("{SEALED}AAAA"), Err(Unreadable))]
    #[case::not_base64(format!("{SEALED}!"), Err(Unreadable))]
    fn a_webhook_opens_only_as_it_was_sealed(
        #[case] stored: String,
        #[case] opened: Result<String, Unreadable>,
    ) {
        assert_eq!(open(Secret::Webhook, &stored), opened);
    }

    fn folder(name: &str) -> std::path::PathBuf {
        let dir = std::env::temp_dir().join(format!("devup24-key-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        dir
    }

    fn same(a: &LessSafeKey, b: &LessSafeKey) -> bool {
        open_with(b, Secret::Header, &seal_with(a, Secret::Header, "x")).as_deref() == Ok("x")
    }

    #[test]
    fn the_key_is_made_once_and_only_the_server_reads_it() {
        let dir = folder("made");
        let made = load(None, &dir).unwrap();
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let mode = std::fs::metadata(dir.join(KEY_FILE))
                .unwrap()
                .permissions()
                .mode();
            assert_eq!(mode & 0o777, 0o600);
        }
        assert!(same(&made, &load(None, &dir).unwrap()), "the next start");
        let given = BASE64.encode([7; 32]);
        assert!(
            !same(&made, &load(Some(&given), &dir).unwrap()),
            "the variable wins"
        );
        assert!(
            same(&made, &load(Some(" "), &dir).unwrap()),
            "an empty one does not"
        );
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[rstest]
    #[case::empty("", "32바이트")]
    #[case::short("AAAA", "32바이트")]
    #[case::not_base64("열쇠", "base64가 아닙니다")]
    fn a_broken_key_file_stops_the_start(#[case] content: &str, #[case] why: &str) {
        let dir = folder(&format!("broken-{}", content.len()));
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(dir.join(KEY_FILE), content).unwrap();
        let said = load(None, &dir).err().unwrap();
        assert!(said.contains(KEY_FILE) && said.contains(why), "{said}");
        // Never replaced by a new one: the stored values would be lost for good.
        assert_eq!(
            std::fs::read_to_string(dir.join(KEY_FILE)).unwrap(),
            content
        );
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn a_monitor_with_two_lost_headers_is_named_once() {
        let mut found = Stored::default();
        for whose in ["a", "a", "b"] {
            found.check(Secret::Header, &mut json!("enc:v1:AAAA"), whose);
        }
        assert_eq!(found.unreadable, ["a", "b"]);
    }

    #[tokio::test]
    async fn an_update_seals_what_is_stored_in_the_clear() {
        let db = testing::db().await;
        let m = testing::monitor(&db).await;
        let customer_id = m.customer_id;
        let mut am = m.into_active_model();
        am.request_headers = Set(Some(
            json!({ "Authorization": "Bearer s3cret", "Accept": "*/*" }),
        ));
        am.update(&db).await.unwrap();
        let channel = async |name: &str, config: Value| {
            notification_channel::ActiveModel {
                customer_id: Set(customer_id),
                name: Set(name.to_string()),
                kind: Set(NotificationKind::Slack),
                config: Set(config),
                is_default: Set(false),
                created_at: Set(chrono::Utc::now().fixed_offset()),
                ..Default::default()
            }
            .insert(&db)
            .await
            .unwrap()
        };
        channel("Slack", json!({ "webhookUrl": URL })).await;
        let mail = json!({ "to": ["ops@example.com"] });
        channel("메일", mail.clone()).await;
        let other = seal_with(&key_of(&[7; 32]).unwrap(), Secret::Webhook, URL);
        channel("옛 열쇠", json!({ "webhookUrl": other })).await;
        // 네이버웍스 has two, and one that does not open is told of once.
        let sealed = |what| seal_with(&key_of(&[7; 32]).unwrap(), what, "s3cret");
        let works = json!({ "clientSecret": sealed(Secret::WorksClient), "privateKey": sealed(Secret::WorksKey) });
        channel("네이버웍스", works).await;
        settings::put(
            &db,
            SMTP_KEY,
            &json!({ "host": "smtp.example.com", "port": 587, "security": "starttls",
                "username": "alerts", "password": "s3cret", "from": "a@example.com" }),
        )
        .await
        .unwrap();

        for error in [
            Some(format!(
                "발송 실패: error sending request for url ({URL}): operation timed out"
            )),
            Some("발송 실패: 응답 코드 404 (no_service)".to_string()),
            None,
        ] {
            notification_log::ActiveModel {
                event: Set(NotificationEvent::Test),
                success: Set(error.is_none()),
                error: Set(error),
                sent_at: Set(chrono::Utc::now().fixed_offset()),
                ..Default::default()
            }
            .insert(&db)
            .await
            .unwrap();
        }

        let unreadable = ["옛 열쇠", "네이버웍스"]
            .map(|name| format!("알림 채널 ‘{name}’"))
            .to_vec();
        let found = seal_stored(&db).await.unwrap();
        assert_eq!(
            (found.sealed, found.cleared, &found.unreadable),
            (4, 1, &unreadable)
        );
        let errors: Vec<Option<String>> = notification_log::Entity::find()
            .all(&db)
            .await
            .unwrap()
            .into_iter()
            .map(|log| log.error)
            .collect();
        assert_eq!(
            errors,
            [
                Some("발송 실패: error sending request: operation timed out".to_string()),
                Some("발송 실패: 응답 코드 404 (no_service)".to_string()),
                None
            ]
        );
        let channels = notification_channel::Entity::find().all(&db).await.unwrap();
        let m = monitor::Entity::find().one(&db).await.unwrap().unwrap();
        let smtp: Value = settings::get(&db, SMTP_KEY).await.unwrap().unwrap();
        let stored = format!("{:?} {:?} {smtp}", channels, m.request_headers);
        assert!(!stored.contains("s3cret"), "{stored}");
        assert_eq!(channels[1].config, mail);
        let url = channels[0].config["webhookUrl"].as_str().unwrap();
        assert_eq!(open(Secret::Webhook, url).as_deref(), Ok(URL));
        let mail = settings::smtp(&db).await.unwrap().unwrap();
        assert_eq!(
            (mail.password.as_deref(), mail.password_lost),
            (Some("s3cret"), false)
        );
        // The next start changes nothing and still says which one is lost.
        assert_eq!(
            seal_stored(&db).await.unwrap(),
            Stored {
                sealed: 0,
                cleared: 0,
                unreadable
            }
        );
    }
}
