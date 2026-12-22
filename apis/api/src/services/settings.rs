//! Install-wide settings stored in app_setting as JSON (SMTP, retention, language and time zone).

use chrono::Utc;
use sea_orm::{ActiveModelTrait, ConnectionTrait, DbErr, EntityTrait, Set};
use serde::{Deserialize, Serialize, de::DeserializeOwned};
use vespera::Schema;

use crate::models::{app_setting, customer};

pub const SMTP_KEY: &str = "smtp";
pub const RETENTION_KEY: &str = "retention";
pub const GENERAL_KEY: &str = "general";
/// 외부 접속 주소 (FR-077): where this server is reached from outside, e.g.
/// "https://monitor.devfive.kr". No row while it is empty.
pub const EXTERNAL_URL_KEY: &str = "external_url";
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
    /// Stored as given; never returned by the API.
    pub password: Option<String>,
    pub from: String,
}

#[derive(Debug, Clone, Copy, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Retention {
    pub check_days: i64,
}

impl Default for Retention {
    fn default() -> Self {
        Self { check_days: 90 }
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

    #[test]
    fn external_addresses_are_an_origin() {
        for (input, kept) in [
            ("https://monitor.devfive.kr", "https://monitor.devfive.kr"),
            (
                " https://Monitor.devfive.kr/ ",
                "https://monitor.devfive.kr",
            ),
            (
                "https://monitor.devfive.kr:443",
                "https://monitor.devfive.kr",
            ),
            ("http://10.0.0.20:3000/", "http://10.0.0.20:3000"),
            ("http://[::1]:3000", "http://[::1]:3000"),
        ] {
            assert_eq!(external_origin(input), Ok(kept.to_string()), "{input}");
        }
        for input in [
            "https://a.com/devup24",
            "https://a.com/?x=1",
            "https://a.com/#top",
        ] {
            assert_eq!(external_origin(input), Err(BadExternalUrl::Path), "{input}");
        }
        for input in [
            "",
            "monitor.devfive.kr",
            "ftp://a.com",
            "https://",
            "https://admin:pw@a.com",
            "javascript:alert(1)",
        ] {
            assert_eq!(
                external_origin(input),
                Err(BadExternalUrl::Shape),
                "{input}"
            );
        }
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

    #[test]
    fn time_zones_have_the_iana_shape() {
        for tz in [
            "UTC",
            "Asia/Seoul",
            "America/Argentina/Buenos_Aires",
            "Etc/GMT+9",
        ] {
            assert!(valid_timezone(tz), "{tz}");
        }
        for tz in ["", "Asia/", "/Seoul", "Asia Seoul", "Asia/서울", "a/../b"] {
            assert!(!valid_timezone(tz), "{tz}");
        }
    }
}
