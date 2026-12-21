use sea_orm::entity::prelude::*;

/// Login sessions. Only the SHA-256 hash of the cookie token is stored.
#[sea_orm::model]
#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "admin_session")]
pub struct Model {
    #[sea_orm(primary_key)]
    pub id: i32,
    #[sea_orm(indexed)]
    pub admin_user_id: i32,
    #[sea_orm(unique)]
    pub token_hash: String,
    #[sea_orm(indexed)]
    pub expires_at: DateTimeWithTimeZone,
    #[sea_orm(default_value = "NOW()")]
    pub last_seen_at: DateTimeWithTimeZone,
    pub user_agent: Option<String>,
    #[sea_orm(default_value = "NOW()")]
    pub created_at: DateTimeWithTimeZone,
    #[sea_orm(belongs_to, from = "admin_user_id", to = "id")]
    pub admin_user: HasOne<super::admin_user::Entity>,
}

// Index definitions (SeaORM uses Statement builders externally)
// (unnamed) on [admin_user_id]
// (unnamed) on [expires_at]
impl ActiveModelBehavior for ActiveModel {}
