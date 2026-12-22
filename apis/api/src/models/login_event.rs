use sea_orm::entity::prelude::*;
use serde::{Deserialize, Serialize};

#[derive(
    Debug, Clone, PartialEq, Eq, EnumIter, DeriveActiveEnum, Serialize, Deserialize, vespera::Schema,
)]
#[serde(rename_all = "camelCase")]
#[sea_orm(
    rs_type = "String",
    db_type = "Enum",
    enum_name = "login_event_login_event_kind"
)]
pub enum LoginEventKind {
    #[sea_orm(string_value = "success")]
    Success,
    #[sea_orm(string_value = "failed")]
    Failed,
    #[sea_orm(string_value = "locked")]
    Locked,
    #[sea_orm(string_value = "address_blocked")]
    AddressBlocked,
    #[sea_orm(string_value = "password_changed")]
    PasswordChanged,
    #[sea_orm(string_value = "two_factor_on")]
    TwoFactorOn,
    #[sea_orm(string_value = "two_factor_off")]
    TwoFactorOff,
    #[sea_orm(string_value = "recovery_codes_renewed")]
    RecoveryCodesRenewed,
}

/// 로그인 기록 in 설정 > 보안 (FR-006): kept for 90 days. A name that is no account is not kept, since people type passwords there.
#[sea_orm::model]
#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "login_event")]
pub struct Model {
    #[sea_orm(primary_key)]
    pub id: i32,
    #[sea_orm(indexed)]
    pub admin_user_id: i32,
    pub kind: LoginEventKind,
    /// What the 내용 column says, e.g. 비밀번호 틀림 (1/5).
    pub note: Option<String>,
    /// Where it came from. Shown with its last two parts hidden.
    pub address: Option<String>,
    #[sea_orm(indexed)]
    pub occurred_at: DateTimeWithTimeZone,
    #[sea_orm(belongs_to, from = "admin_user_id", to = "id")]
    pub admin_user: HasOne<super::admin_user::Entity>,
}

// Index definitions (SeaORM uses Statement builders externally)
// (unnamed) on [admin_user_id]
// (unnamed) on [occurred_at]
impl ActiveModelBehavior for ActiveModel {}
