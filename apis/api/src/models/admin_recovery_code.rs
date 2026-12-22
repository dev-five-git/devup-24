use sea_orm::entity::prelude::*;

/// Recovery codes of 2단계 인증: ten at a time, each works once instead of the authenticator app (FR-005).
#[sea_orm::model]
#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "admin_recovery_code")]
pub struct Model {
    #[sea_orm(primary_key)]
    pub id: i32,
    #[sea_orm(indexed)]
    pub admin_user_id: i32,
    /// SHA-256 of the code without its hyphen. The code itself is shown once and never kept.
    pub code_hash: String,
    pub used_at: Option<DateTimeWithTimeZone>,
    #[sea_orm(belongs_to, from = "admin_user_id", to = "id")]
    pub admin_user: HasOne<super::admin_user::Entity>,
}

// Index definitions (SeaORM uses Statement builders externally)
// (unnamed) on [admin_user_id]
impl ActiveModelBehavior for ActiveModel {}
