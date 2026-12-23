//! Install-wide settings stored in app_setting as JSON (SMTP, retention, language and time zone).

use chrono::Utc;
use sea_orm::{ActiveModelTrait, ConnectionTrait, DbErr, EntityTrait, Set};
use serde::{Deserialize, Serialize, de::DeserializeOwned};
use vespera::Schema;

use crate::models::{app_setting, customer};
use crate::services::secrets::{self, Secret, Unreadable};

pub const SMTP_KEY: &str = "smtp";
pub const RETENTION_KEY: &str = "retention";
pub const GENERAL_KEY: &str = "general";
/// 외부 접속 주소 (FR-077): where this server is reached from outside, e.g.
/// "https://monitor.devfive.kr". No row while it is empty.
pub const EXTERNAL_URL_KEY: &str = "external_url";
/// Set while the 대시보드's notice about the empty address stays closed (SCR-03-D2).
pub const EXTERNAL_URL_NOTICE_KEY: &str = "external_url_notice_closed";
const INSTALL_ID_KEY: &str = "install_id";

/// Screen language of the admin and status pages.
#[derive(Debug, Clone, Copy, Deserialize, Serialize, Schema, PartialEq, Eq, Default)]
#[serde(rename_all = "camelCase")]
pub enum Language {
    #[default]
    Ko,
    En,
}

/// Screen language and the time zone used to show times (SCR-01, SCR-13).
#[derive(Debug, Clone, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct General {
    pub language: Language,
    /// IANA time zone, e.g. "Asia/Seoul".
    pub timezone: String,
}

impl Default for General {
    fn default() -> Self {
        Self {
            language: Language::Ko,
            timezone: "Asia/Seoul".to_string(),
        }
    }
}

/// IANA zone name shape: "UTC", "Asia/Seoul", "America/Argentina/Buenos_Aires", "Etc/GMT+9".
/// The browser resolves the zone; this only rejects values that cannot be one.
pub fn valid_timezone(tz: &str) -> bool {
    tz.len() <= 64
        && tz.split('/').all(|part| {
            !part.is_empty()
                && part
                    .chars()
                    .all(|c| c.is_ascii_alphanumeric() || matches!(c, '_' | '-' | '+'))
        })
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum BadExternalUrl {
    /// Not http(s)://host(:port).
    Shape,
    /// Something follows the host: a path, a query or a fragment.
    Path,
}

/// "https://Monitor.devfive.kr/" → "https://monitor.devfive.kr". Only the scheme, the host and
/// the port are taken; the screens and the API answer from the root.
pub fn external_origin(input: &str) -> Result<String, BadExternalUrl> {
    let url = reqwest::Url::parse(input.trim()).map_err(|_| BadExternalUrl::Shape)?;
    if !matches!(url.scheme(), "http" | "https")
        || url.host_str().is_none_or(str::is_empty)
        || !url.username().is_empty()
        || url.password().is_some()
    {
        return Err(BadExternalUrl::Shape);
    }
    if url.path() != "/" || url.query().is_some() || url.fragment().is_some() {
        return Err(BadExternalUrl::Path);
    }
    Ok(url.origin().ascii_serialization())
}

/// The customer's time zone, else the install's (FR-044).
pub async fn timezone_of<C: ConnectionTrait>(
    db: &C,
    customer_id: Option<i32>,
) -> Result<String, DbErr> {
    if let Some(id) = customer_id
        && let Some(own) = customer::Entity::find_by_id(id)
            .one(db)
            .await?
            .and_then(|c| c.timezone)
    {
        return Ok(own);
    }
    let general: Option<General> = get(db, GENERAL_KEY).await?;
    Ok(general.unwrap_or_default().timezone)
}

pub async fn external_url<C: ConnectionTrait>(db: &C) -> Result<Option<String>, DbErr> {
    get(db, EXTERNAL_URL_KEY).await
}

/// 설치 번호: tells this install from another Devup24 answering at the same address.
pub async fn install_id<C: ConnectionTrait>(db: &C) -> Result<String, DbErr> {
    if let Some(id) = get(db, INSTALL_ID_KEY).await? {
        return Ok(id);
    }
    let id = crate::auth::random_token()[..16].to_string();
    put(db, INSTALL_ID_KEY, &id).await?;
    Ok(id)
}

#[derive(Debug, Clone, Copy, Deserialize, Serialize, Schema, PartialEq, Eq, Default)]
#[serde(rename_all = "camelCase")]
pub enum SmtpSecurity {
    /// STARTTLS upgrade, usually port 587.
    #[default]
    Starttls,
    /// Implicit TLS, usually port 465.
    Tls,
    /// Plain SMTP for a trusted local relay only.
    None,
}

#[derive(Debug, Clone, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct SmtpSettings {
    pub host: String,
    pub port: u16,
    pub security: SmtpSecurity,
    pub username: Option<String>,
    /// Sealed in the database (services/secrets.rs); never returned by the API.
    pub password: Option<String>,
    pub from: String,
    /// A password is stored but this install's key does not open it.
    #[serde(skip)]
    pub password_lost: bool,
}

/// The mail server with its password in the clear, for sending.
pub async fn smtp<C: ConnectionTrait>(db: &C) -> Result<Option<SmtpSettings>, DbErr> {
    let stored: Option<SmtpSettings> = get(db, SMTP_KEY).await?;
    Ok(stored.map(|mut s| {
        match s
            .password
            .take()
            .map(|p| secrets::open(Secret::MailPassword, &p))
        {
            Some(Ok(password)) => s.password = Some(password),
            Some(Err(Unreadable)) => s.password_lost = true,
            None => {}
        }
        s
    }))
}

pub async fn put_smtp<C: ConnectionTrait>(db: &C, value: &SmtpSettings) -> Result<(), DbErr> {
    let sealed = SmtpSettings {
        password: value
            .password
            .as_deref()
            .map(|p| secrets::seal(Secret::MailPassword, p)),
        ..value.clone()
    };
    put(db, SMTP_KEY, &sealed).await
}

#[derive(Debug, Clone, Copy, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Retention {
    pub check_days: i64,
    /// 요약 보관 기간, which 장애 이력 and 발송 기록 follow. Not in what was saved before v0.4.
    #[serde(default = "two_years")]
    pub summary_days: i64,
}

const fn two_years() -> i64 {
    730
}

impl Retention {
    /// 1년 · 2년 · 3년 · 5년, a year being 365 days.
    pub const SUMMARY_DAYS: [i64; 4] = [365, 730, 1095, 1825];

    /// 확인 기록 and summaries, whatever was stored: the summaries are never kept shorter.
    pub fn days(self) -> (i64, i64) {
        let checks = self.check_days.clamp(7, 730);
        (checks, self.summary_days.clamp(365, 1825).max(checks))
    }
}

impl Default for Retention {
    fn default() -> Self {
        Self {
            check_days: 90,
            summary_days: two_years(),
        }
    }
}

pub async fn get<C: ConnectionTrait, T: DeserializeOwned>(
    db: &C,
    key: &str,
) -> Result<Option<T>, DbErr> {
    Ok(app_setting::Entity::find_by_id(key.to_string())
        .one(db)
        .await?
        .and_then(|row| serde_json::from_value(row.value).ok()))
}

pub async fn remove<C: ConnectionTrait>(db: &C, key: &str) -> Result<(), DbErr> {
    app_setting::Entity::delete_by_id(key.to_string())
        .exec(db)
        .await?;
    Ok(())
}

pub async fn put<C: ConnectionTrait, T: Serialize>(
    db: &C,
    key: &str,
    value: &T,
) -> Result<(), DbErr> {
    let json = serde_json::to_value(value).map_err(|e| DbErr::Custom(e.to_string()))?;
    let now = Utc::now().fixed_offset();
    match app_setting::Entity::find_by_id(key.to_string())
        .one(db)
        .await?
    {
        Some(row) => {
            let mut am: app_setting::ActiveModel = row.into();
            am.value = Set(json);
            am.updated_at = Set(now);
            am.update(db).await?;
        }
        None => {
            app_setting::ActiveModel {
                key: Set(key.to_string()),
                value: Set(json),
                updated_at: Set(now),
            }
            .insert(db)
            .await?;
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::services::summaries::testing;
    use rstest::rstest;

    #[rstest]
    #[case::as_given("https://monitor.devfive.kr", Ok("https://monitor.devfive.kr"))]
    #[case::trimmed_and_lower(" https://Monitor.devfive.kr/ ", Ok("https://monitor.devfive.kr"))]
    #[case::usual_port("https://monitor.devfive.kr:443", Ok("https://monitor.devfive.kr"))]
    #[case::own_port("http://10.0.0.20:3000/", Ok("http://10.0.0.20:3000"))]
    #[case::ipv6("http://[::1]:3000", Ok("http://[::1]:3000"))]
    #[case::path("https://a.com/devup24", Err(BadExternalUrl::Path))]
    #[case::query("https://a.com/?x=1", Err(BadExternalUrl::Path))]
    #[case::fragment("https://a.com/#top", Err(BadExternalUrl::Path))]
    #[case::empty("", Err(BadExternalUrl::Shape))]
    #[case::no_scheme("monitor.devfive.kr", Err(BadExternalUrl::Shape))]
    #[case::other_scheme("ftp://a.com", Err(BadExternalUrl::Shape))]
    #[case::no_host("https://", Err(BadExternalUrl::Shape))]
    #[case::credentials("https://admin:pw@a.com", Err(BadExternalUrl::Shape))]
    #[case::script("javascript:alert(1)", Err(BadExternalUrl::Shape))]
    fn external_addresses_are_an_origin(
        #[case] input: &str,
        #[case] expected: Result<&str, BadExternalUrl>,
    ) {
        assert_eq!(external_origin(input), expected.map(str::to_string));
    }

    /// The order of FR-044: the customer's own, then the install's.
    #[rstest]
    #[case::own(Some("Europe/London"), "Europe/London")]
    #[case::none(None, "America/New_York")]
    #[tokio::test]
    async fn a_customer_without_a_zone_uses_the_installs(
        #[case] own: Option<&str>,
        #[case] expected: &str,
    ) {
        let db = testing::db().await;
        let general = General {
            timezone: "America/New_York".to_string(),
            ..General::default()
        };
        put(&db, GENERAL_KEY, &general).await.unwrap();
        let customer_id = testing::monitor(&db).await.customer_id;
        let row = customer::Entity::find_by_id(customer_id)
            .one(&db)
            .await
            .unwrap()
            .unwrap();
        let mut am: customer::ActiveModel = row.into();
        am.timezone = Set(own.map(str::to_string));
        am.update(&db).await.unwrap();
        assert_eq!(timezone_of(&db, Some(customer_id)).await.unwrap(), expected);
    }

    #[tokio::test]
    async fn an_install_keeps_its_number() {
        let db = testing::db().await;
        let id = install_id(&db).await.unwrap();
        assert_eq!(id.len(), 16);
        assert_eq!(install_id(&db).await.unwrap(), id);
        assert_ne!(install_id(&testing::db().await).await.unwrap(), id);
    }

    #[tokio::test]
    async fn a_removed_setting_is_gone() {
        let db = testing::db().await;
        remove(&db, EXTERNAL_URL_KEY).await.unwrap();
        put(&db, EXTERNAL_URL_KEY, &"https://a.com").await.unwrap();
        assert_eq!(
            external_url(&db).await.unwrap().as_deref(),
            Some("https://a.com")
        );
        remove(&db, EXTERNAL_URL_KEY).await.unwrap();
        assert_eq!(external_url(&db).await.unwrap(), None);
    }

    #[rstest]
    #[case("UTC", true)]
    #[case("Asia/Seoul", true)]
    #[case("America/Argentina/Buenos_Aires", true)]
    #[case("Etc/GMT+9", true)]
    #[case("", false)]
    #[case("Asia/", false)]
    #[case("/Seoul", false)]
    #[case("Asia Seoul", false)]
    #[case("Asia/서울", false)]
    #[case("a/../b", false)]
    fn time_zones_have_the_iana_shape(#[case] name: &str, #[case] valid: bool) {
        assert_eq!(valid_timezone(name), valid);
    }
}
