use sea_orm::entity::prelude::*;

/// A login whose password was right and whose 2단계 인증 number is next (/login/2fa). Lives five minutes.
#[sea_orm::model]
#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "login_challenge")]
pub struct Model {
    #[sea_orm(primary_key)]
    pub id: i32,
    #[sea_orm(indexed)]
    pub admin_user_id: i32,
    #[sea_orm(unique)]
    pub token_hash: String,
    /// 로그인 유지 (7일) as it was ticked with the password.
    pub remember: bool,
    #[sea_orm(indexed)]
    pub expires_at: DateTimeWithTimeZone,
    #[sea_orm(belongs_to, from = "admin_user_id", to = "id")]
    pub admin_user: HasOne<super::admin_user::Entity>,
}

// Index definitions (SeaORM uses Statement builders externally)
// (unnamed) on [admin_user_id]
// (unnamed) on [expires_at]
impl ActiveModelBehavior for ActiveModel {}
