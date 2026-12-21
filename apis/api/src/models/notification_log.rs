use sea_orm::entity::prelude::*;
use serde::{Deserialize, Serialize};

#[derive(
    Debug, Clone, PartialEq, Eq, EnumIter, DeriveActiveEnum, Serialize, Deserialize, vespera::Schema,
)]
#[serde(rename_all = "camelCase")]
#[sea_orm(
    rs_type = "String",
    db_type = "Enum",
    enum_name = "notification_log_notification_event"
)]
pub enum NotificationEvent {
    #[sea_orm(string_value = "down")]
    Down,
    #[sea_orm(string_value = "up")]
    Up,
    #[sea_orm(string_value = "renotify")]
    Renotify,
    #[sea_orm(string_value = "cert_expiring")]
    CertExpiring,
    #[sea_orm(string_value = "test")]
    Test,
}

/// Delivery record per alert and channel (SCR-06-2).
#[sea_orm::model]
#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "notification_log")]
pub struct Model {
    #[sea_orm(primary_key)]
    pub id: i64,
    #[sea_orm(indexed)]
    pub channel_id: Option<i32>,
    #[sea_orm(indexed)]
    pub monitor_id: Option<i32>,
    #[sea_orm(indexed)]
    pub incident_id: Option<i32>,
    pub event: NotificationEvent,
    pub success: bool,
    pub error: Option<String>,
    #[sea_orm(default_value = "NOW()")]
    pub sent_at: DateTimeWithTimeZone,
    #[sea_orm(belongs_to, from = "channel_id", to = "id")]
    pub channel: HasOne<super::notification_channel::Entity>,
    #[sea_orm(belongs_to, from = "monitor_id", to = "id")]
    pub monitor: HasOne<super::monitor::Entity>,
    #[sea_orm(belongs_to, from = "incident_id", to = "id")]
    pub incident: HasOne<super::incident::Entity>,
}

// Index definitions (SeaORM uses Statement builders externally)
// (unnamed) on [channel_id]
// (unnamed) on [monitor_id]
// (unnamed) on [incident_id]
impl ActiveModelBehavior for ActiveModel {}
