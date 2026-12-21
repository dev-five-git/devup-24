use sea_orm::entity::prelude::*;

/// Administrator accounts created at first-run setup (SCR-01) and used for login (SCR-02).
#[sea_orm::model]
#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "admin_user")]
pub struct Model {
    #[sea_orm(primary_key)]
    pub id: i32,
    #[sea_orm(unique)]
    pub username: String,
    /// argon2id PHC string. Never exposed.
    pub password_hash: String,
    #[sea_orm(default_value = 0)]
    pub failed_login_count: i32,
    /// Lock after 5 consecutive failures (SCR-02-3).
    pub locked_until: Option<DateTimeWithTimeZone>,
    pub last_login_at: Option<DateTimeWithTimeZone>,
    #[sea_orm(default_value = "NOW()")]
    pub created_at: DateTimeWithTimeZone,
    pub updated_at: Option<DateTimeWithTimeZone>,
    #[sea_orm(has_many)]
    pub admin_sessions: HasMany<super::admin_session::Entity>,
}

impl ActiveModelBehavior for ActiveModel {}
