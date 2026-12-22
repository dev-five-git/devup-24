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
    /// The base32 secret shared with the authenticator app while 2단계 인증 is on (FR-005), encrypted (services/secrets.rs). Never exposed after 켜기.
    pub totp_secret: Option<String>,
    /// The secret 켜기 shows, encrypted too, until a number made from it is typed right.
    pub totp_pending: Option<String>,
    pub totp_enabled_at: Option<DateTimeWithTimeZone>,
    /// The 30 seconds (unix time / 30) of the last number used, so a number works once.
    pub totp_last_step: Option<i64>,
    #[sea_orm(has_many)]
    pub login_challenges: HasMany<super::login_challenge::Entity>,
    #[sea_orm(has_many)]
    pub admin_recovery_codes: HasMany<super::admin_recovery_code::Entity>,
    #[sea_orm(has_many)]
    pub login_events: HasMany<super::login_event::Entity>,
    #[sea_orm(has_many)]
    pub admin_sessions: HasMany<super::admin_session::Entity>,
}

impl ActiveModelBehavior for ActiveModel {}
