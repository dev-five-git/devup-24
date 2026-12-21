use sea_orm::entity::prelude::*;
use serde::{Deserialize, Serialize};

#[derive(
    Debug, Clone, PartialEq, Eq, EnumIter, DeriveActiveEnum, Serialize, Deserialize, vespera::Schema,
)]
#[serde(rename_all = "camelCase")]
#[sea_orm(
    rs_type = "String",
    db_type = "Enum",
    enum_name = "status_notice_notice_state"
)]
pub enum NoticeState {
    #[sea_orm(string_value = "investigating")]
    Investigating,
    #[sea_orm(string_value = "identified")]
    Identified,
    #[sea_orm(string_value = "monitoring")]
    Monitoring,
    #[sea_orm(string_value = "resolved")]
    Resolved,
}

/// Incident notice shown on a status page (SCR-08-3/4, SCR-09).
#[sea_orm::model]
#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "status_notice")]
pub struct Model {
    #[sea_orm(primary_key)]
    pub id: i32,
    #[sea_orm(indexed)]
    pub status_page_id: i32,
    pub title: String,
    #[sea_orm(default_value = "investigating")]
    pub state: NoticeState,
    pub resolved_at: Option<DateTimeWithTimeZone>,
    /// The outage this notice was posted for (04 상태 페이지에 공지 올리기, 06-2 공지 보기). No foreign key, so adding it never rebuilds the SQLite table; a removed incident leaves a dangling id that reads as none.
    pub incident_id: Option<i32>,
    #[sea_orm(default_value = "NOW()")]
    pub created_at: DateTimeWithTimeZone,
    pub updated_at: Option<DateTimeWithTimeZone>,
    #[sea_orm(belongs_to, from = "status_page_id", to = "id")]
    pub status_page: HasOne<super::status_page::Entity>,
    #[sea_orm(has_many)]
    pub status_notice_monitors: HasMany<super::status_notice_monitor::Entity>,
    #[sea_orm(has_many, via = "status_notice_monitor")]
    pub monitors_via_status_notice_monitor: HasMany<super::monitor::Entity>,
    #[sea_orm(has_many)]
    pub status_notice_updates: HasMany<super::status_notice_update::Entity>,
}

// Index definitions (SeaORM uses Statement builders externally)
// (unnamed) on [status_page_id]
impl ActiveModelBehavior for ActiveModel {}
