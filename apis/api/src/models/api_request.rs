use sea_orm::entity::prelude::*;

/// 요청 고유값 (FR-039): what a key sent once with an Idempotency-Key and what it was told, for 24 hours. The same again is answered from here and not done again.
#[sea_orm::model]
#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "api_request")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub api_key_id: i32,
    #[sea_orm(primary_key)]
    pub request_key: String,
    /// SHA-256 of the method, the address and the body: the same key with another request is refused.
    pub digest: String,
    /// null: still being done.
    pub status: Option<i32>,
    /// The body, sealed (services/secrets.rs): it may hold the address a batch job signals to.
    pub answer: Option<String>,
    #[sea_orm(indexed)]
    pub created_at: DateTimeWithTimeZone,
    #[sea_orm(belongs_to, from = "api_key_id", to = "id")]
    pub api_key: HasOne<super::api_key::Entity>,
}

// Index definitions (SeaORM uses Statement builders externally)
// (unnamed) on [created_at]
impl ActiveModelBehavior for ActiveModel {}
