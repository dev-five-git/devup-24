use sea_orm::entity::prelude::*;

/// 자체 도메인 of a status page (FR-035, SCR-08-6) and what the last look at it found (services/domain_state.rs).
#[sea_orm::model]
#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "status_page_domain")]
pub struct Model {
    #[sea_orm(primary_key)]
    pub status_page_id: i32,
    /// Lowercase, as the DNS has it, e.g. status.devfive.kr.
    #[sea_orm(unique)]
    pub domain: String,
    #[sea_orm(default_value = false)]
    pub connected: bool,
    /// It was connected and is not any more: when that was first found. The looks after it do not change it.
    pub lost_at: Option<DateTimeWithTimeZone>,
    /// Why it is not connected: Reason of services/domain_state.rs, as the API tells it.
    pub reason: Option<String>,
    /// Looked at every hour until then.
    pub trying_until: DateTimeWithTimeZone,
    pub checked_at: Option<DateTimeWithTimeZone>,
    /// Where the DNS led at the last look (지금 값). null: it could not be asked.
    pub records: Option<Json>,
    /// Where it led when an admin's browser found this server there.
    pub seen_from_outside: Option<Json>,
    #[sea_orm(default_value = "NOW()")]
    pub created_at: DateTimeWithTimeZone,
    #[sea_orm(belongs_to, from = "status_page_id", to = "id")]
    pub status_page: HasOne<super::status_page::Entity>,
}

impl ActiveModelBehavior for ActiveModel {}
