//! Install-wide settings stored in app_setting as JSON (SMTP, retention).

use chrono::Utc;
use sea_orm::{ActiveModelTrait, ConnectionTrait, DbErr, EntityTrait, Set};
use serde::{Deserialize, Serialize, de::DeserializeOwned};
use vespera::Schema;

use crate::models::app_setting;

pub const SMTP_KEY: &str = "smtp";
pub const RETENTION_KEY: &str = "retention";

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
