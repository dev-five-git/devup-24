use sea_orm::entity::prelude::*;
use serde::{Deserialize, Serialize};

#[derive(
    Debug, Clone, PartialEq, Eq, EnumIter, DeriveActiveEnum, Serialize, Deserialize, vespera::Schema,
)]
#[serde(rename_all = "camelCase")]
#[sea_orm(
    rs_type = "String",
    db_type = "Enum",
    enum_name = "notification_channel_notification_kind"
)]
pub enum NotificationKind {
    #[sea_orm(string_value = "slack")]
    Slack,
    #[sea_orm(string_value = "jandi")]
    Jandi,
    #[sea_orm(string_value = "email")]
    Email,
}

/// Alert destination (SCR-07). config holds webhook URL or recipients and is never returned unmasked.
#[sea_orm::model]
#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "notification_channel")]
pub struct Model {
    #[sea_orm(primary_key)]
    pub id: i32,
    #[sea_orm(indexed)]
    pub customer_id: i32,
    pub name: String,
    pub kind: NotificationKind,
    /// What the channel is when kind has no word for it: 'naverWorks' (FR-026). An enum value would rebuild the table on SQLite; kind says nothing then.
    pub service: Option<String>,
    pub config: Json,
    #[sea_orm(default_value = false)]
    pub is_default: bool,
    #[sea_orm(default_value = "NOW()")]
    pub created_at: DateTimeWithTimeZone,
    pub updated_at: Option<DateTimeWithTimeZone>,
    #[sea_orm(belongs_to, from = "customer_id", to = "id")]
    pub customer: HasOne<super::customer::Entity>,
    #[sea_orm(has_many)]
    pub monitor_channels: HasMany<super::monitor_channel::Entity>,
    #[sea_orm(has_many, via = "monitor_channel")]
    pub monitors_via_monitor_channel: HasMany<super::monitor::Entity>,
    #[sea_orm(has_many)]
    pub notification_logs: HasMany<super::notification_log::Entity>,
}

// Index definitions (SeaORM uses Statement builders externally)
// (unnamed) on [customer_id]
impl ActiveModelBehavior for ActiveModel {}
