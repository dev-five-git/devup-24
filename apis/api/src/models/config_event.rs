use sea_orm::entity::prelude::*;
use serde::{Deserialize, Serialize};

#[derive(
    Debug, Clone, PartialEq, Eq, EnumIter, DeriveActiveEnum, Serialize, Deserialize, vespera::Schema,
)]
#[serde(rename_all = "camelCase")]
#[sea_orm(
    rs_type = "String",
    db_type = "Enum",
    enum_name = "config_event_config_event_kind"
)]
pub enum ConfigEventKind {
    #[sea_orm(string_value = "secrets_exported")]
    SecretsExported,
    #[sea_orm(string_value = "imported")]
    Imported,
}

/// A 설정 파일 (FR-042) that went out with its secrets, or came in: shown in 보안 기록 and kept for 90 days as well. As with an API 키, the name of the customer stays when that is deleted.
#[sea_orm::model]
#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "config_event")]
pub struct Model {
    #[sea_orm(primary_key)]
    pub id: i32,
    pub kind: ConfigEventKind,
    /// 데브파이브(사내), and how much came in.
    pub note: String,
    /// Where it came from. Shown with its last two parts hidden.
    pub address: Option<String>,
    #[sea_orm(indexed)]
    pub occurred_at: DateTimeWithTimeZone,
}

// Index definitions (SeaORM uses Statement builders externally)
// (unnamed) on [occurred_at]
impl ActiveModelBehavior for ActiveModel {}
