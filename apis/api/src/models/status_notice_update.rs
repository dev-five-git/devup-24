use sea_orm::entity::prelude::*;
use serde::{Deserialize, Serialize};

#[derive(
    Debug, Clone, PartialEq, Eq, EnumIter, DeriveActiveEnum, Serialize, Deserialize, vespera::Schema,
)]
#[serde(rename_all = "camelCase")]
#[sea_orm(
    rs_type = "String",
    db_type = "Enum",
    enum_name = "status_notice_update_notice_update_state"
)]
pub enum NoticeUpdateState {
    #[sea_orm(string_value = "investigating")]
    Investigating,
    #[sea_orm(string_value = "identified")]
    Identified,
    #[sea_orm(string_value = "monitoring")]
    Monitoring,
    #[sea_orm(string_value = "resolved")]
    Resolved,
}

/// Progress entries of a notice (SCR-08-5).
#[sea_orm::model]
#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "status_notice_update")]
pub struct Model {
    #[sea_orm(primary_key)]
    pub id: i32,
    #[sea_orm(indexed)]
    pub status_notice_id: i32,
    pub state: NoticeUpdateState,
    pub body: String,
    #[sea_orm(default_value = "NOW()")]
    pub created_at: DateTimeWithTimeZone,
    #[sea_orm(belongs_to, from = "status_notice_id", to = "id")]
    pub status_notice: HasOne<super::status_notice::Entity>,
}

// Index definitions (SeaORM uses Statement builders externally)
// (unnamed) on [status_notice_id]
impl ActiveModelBehavior for ActiveModel {}
