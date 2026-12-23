use sea_orm::entity::prelude::*;
use serde::{Deserialize, Serialize};

#[derive(
    Debug, Clone, PartialEq, Eq, EnumIter, DeriveActiveEnum, Serialize, Deserialize, vespera::Schema,
)]
#[serde(rename_all = "camelCase")]
#[sea_orm(
    rs_type = "String",
    db_type = "Enum",
    enum_name = "api_key_api_key_role"
)]
pub enum ApiKeyRole {
    #[sea_orm(string_value = "edit")]
    Edit,
    #[sea_orm(string_value = "read")]
    Read,
}

/// API 키 (FR-040, SCR-12): one customer and one role each. The key itself is shown once and never stored, only its SHA-256.
#[sea_orm::model]
#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "api_key")]
pub struct Model {
    #[sea_orm(primary_key)]
    pub id: i32,
    #[sea_orm(indexed)]
    pub customer_id: i32,
    pub name: String,
    #[sea_orm(unique)]
    pub key_hash: String,
    /// 앞 8자리: all that the list can show of it.
    pub starts_with: String,
    pub role: ApiKeyRole,
    /// The last second of the day picked, in the customer's timezone. null: 만료 없음.
    pub expires_at: Option<DateTimeWithTimeZone>,
    /// null: it is on.
    pub turned_off_at: Option<DateTimeWithTimeZone>,
    pub last_used_at: Option<DateTimeWithTimeZone>,
    #[sea_orm(default_value = "NOW()")]
    pub created_at: DateTimeWithTimeZone,
    #[sea_orm(belongs_to, from = "customer_id", to = "id")]
    pub customer: HasOne<super::customer::Entity>,
    #[sea_orm(has_many)]
    pub api_requests: HasMany<super::api_request::Entity>,
}

// Index definitions (SeaORM uses Statement builders externally)
// (unnamed) on [customer_id]
impl ActiveModelBehavior for ActiveModel {}
