use sea_orm::entity::prelude::*;
use serde::{Deserialize, Serialize};

#[derive(
    Debug, Clone, PartialEq, Eq, EnumIter, DeriveActiveEnum, Serialize, Deserialize, vespera::Schema,
)]
#[serde(rename_all = "camelCase")]
#[sea_orm(
    rs_type = "String",
    db_type = "Enum",
    enum_name = "system_event_system_event_kind"
)]
pub enum SystemEventKind {
    #[sea_orm(string_value = "probe_outage")]
    ProbeOutage,
    #[sea_orm(string_value = "probe_recovered")]
    ProbeRecovered,
}

/// Events of Devup24 itself in the recent events feed (SCR-03 최근 이벤트), e.g. 감시 서버 연결 회복.
#[sea_orm::model]
#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "system_event")]
pub struct Model {
    #[sea_orm(primary_key)]
    pub id: i64,
    #[sea_orm(indexed)]
    pub customer_id: i32,
    pub kind: SystemEventKind,
    pub message: Option<String>,
    #[sea_orm(indexed, default_value = "NOW()")]
    pub occurred_at: DateTimeWithTimeZone,
    #[sea_orm(belongs_to, from = "customer_id", to = "id")]
    pub customer: HasOne<super::customer::Entity>,
}

// Index definitions (SeaORM uses Statement builders externally)
// (unnamed) on [customer_id]
// (unnamed) on [occurred_at]
impl ActiveModelBehavior for ActiveModel {}
