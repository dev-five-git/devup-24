use sea_orm::entity::prelude::*;
use serde::{Deserialize, Serialize};

#[derive(
    Debug, Clone, PartialEq, Eq, EnumIter, DeriveActiveEnum, Serialize, Deserialize, vespera::Schema,
)]
#[serde(rename_all = "camelCase")]
#[sea_orm(
    rs_type = "String",
    db_type = "Enum",
    enum_name = "monitor_event_monitor_event_kind"
)]
pub enum MonitorEventKind {
    #[sea_orm(string_value = "down")]
    Down,
    #[sea_orm(string_value = "up")]
    Up,
    #[sea_orm(string_value = "paused")]
    Paused,
    #[sea_orm(string_value = "resumed")]
    Resumed,
    #[sea_orm(string_value = "cert_expiring")]
    CertExpiring,
    #[sea_orm(string_value = "heartbeat")]
    Heartbeat,
}

/// Recent events feed (SCR-03 최근 이벤트).
#[sea_orm::model]
#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "monitor_event")]
pub struct Model {
    #[sea_orm(primary_key)]
    pub id: i64,
    #[sea_orm(indexed)]
    pub customer_id: i32,
    #[sea_orm(indexed)]
    pub monitor_id: i32,
    pub kind: MonitorEventKind,
    pub message: Option<String>,
    #[sea_orm(indexed, default_value = "NOW()")]
    pub occurred_at: DateTimeWithTimeZone,
    #[sea_orm(belongs_to, from = "customer_id", to = "id")]
    pub customer: HasOne<super::customer::Entity>,
    #[sea_orm(belongs_to, from = "monitor_id", to = "id")]
    pub monitor: HasOne<super::monitor::Entity>,
}

// Index definitions (SeaORM uses Statement builders externally)
// (unnamed) on [customer_id]
// (unnamed) on [monitor_id]
// (unnamed) on [occurred_at]
impl ActiveModelBehavior for ActiveModel {}
