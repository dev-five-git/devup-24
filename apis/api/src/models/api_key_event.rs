use sea_orm::entity::prelude::*;
use serde::{Deserialize, Serialize};

#[derive(
    Debug, Clone, PartialEq, Eq, EnumIter, DeriveActiveEnum, Serialize, Deserialize, vespera::Schema,
)]
#[serde(rename_all = "camelCase")]
#[sea_orm(
    rs_type = "String",
    db_type = "Enum",
    enum_name = "api_key_event_api_key_event_kind"
)]
pub enum ApiKeyEventKind {
    #[sea_orm(string_value = "issued")]
    Issued,
    #[sea_orm(string_value = "on")]
    On,
    #[sea_orm(string_value = "off")]
    Off,
    #[sea_orm(string_value = "deleted")]
    Deleted,
    #[sea_orm(string_value = "refused")]
    Refused,
}

/// What was done with API 키 (FR-040), shown with the 로그인 기록 as 보안 기록 and kept for 90 days as well. It points at nothing: the names stay when the key or its customer is deleted.
#[sea_orm::model]
#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "api_key_event")]
pub struct Model {
    #[sea_orm(primary_key)]
    pub id: i32,
    pub kind: ApiKeyEventKind,
    /// 배포 자동화 · 데브파이브(사내), and what was refused.
    pub note: String,
    /// Where it came from. Shown with its last two parts hidden.
    pub address: Option<String>,
    #[sea_orm(indexed)]
    pub occurred_at: DateTimeWithTimeZone,
}

// Index definitions (SeaORM uses Statement builders externally)
// (unnamed) on [occurred_at]
impl ActiveModelBehavior for ActiveModel {}
