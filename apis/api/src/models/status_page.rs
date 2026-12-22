use sea_orm::entity::prelude::*;

/// Public status page (SCR-08, SCR-09). Served at /status/{slug} in MVP.
#[sea_orm::model]
#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "status_page")]
pub struct Model {
    #[sea_orm(primary_key)]
    pub id: i32,
    #[sea_orm(indexed)]
    pub customer_id: i32,
    #[sea_orm(unique)]
    pub slug: String,
    pub title: String,
    pub description: Option<String>,
    pub logo_url: Option<String>,
    /// SCR-08-2 로고 대체 글, read by screen readers; required once a logo is set.
    pub logo_alt: Option<String>,
    /// SCR-08-2 표시 언어 of the public page: ko (default) or en.
    pub language: Option<String>,
    /// SCR-08-2 시간대 of the public page; none uses the install's.
    pub timezone: Option<String>,
    /// SCR-08-2 아래쪽 글 (선택), e.g. 문의: support@devfive.kr.
    pub footer: Option<String>,
    #[sea_orm(default_value = true)]
    pub is_published: bool,
    /// 비공개로 보기 (FR-036): only with the password, or signed in as an admin. Nullable so SQLite adds it without a table rebuild.
    pub is_private: Option<bool>,
    /// Argon2 hash of the visitors' password; none while 비공개로 보기 is off. A new one asks everyone again.
    pub password_hash: Option<String>,
    /// 아래쪽 표시: true = without 'Powered by Devup24'. Nullable so SQLite adds it without a table rebuild.
    pub powered_by_hidden: Option<bool>,
    #[sea_orm(default_value = "NOW()")]
    pub created_at: DateTimeWithTimeZone,
    pub updated_at: Option<DateTimeWithTimeZone>,
    #[sea_orm(belongs_to, from = "customer_id", to = "id")]
    pub customer: HasOne<super::customer::Entity>,
    #[sea_orm(has_many)]
    pub maintenance_pages: HasMany<super::maintenance_page::Entity>,
    #[sea_orm(has_many, via = "maintenance_page")]
    pub maintenances_via_maintenance_page: HasMany<super::maintenance::Entity>,
    #[sea_orm(has_many)]
    pub status_notices: HasMany<super::status_notice::Entity>,
    #[sea_orm(has_many)]
    pub status_page_monitors: HasMany<super::status_page_monitor::Entity>,
    #[sea_orm(has_many, via = "status_page_monitor")]
    pub monitors_via_status_page_monitor: HasMany<super::monitor::Entity>,
    #[sea_orm(has_one)]
    pub status_page_domain: HasOne<super::status_page_domain::Entity>,
}

// Index definitions (SeaORM uses Statement builders externally)
// (unnamed) on [customer_id]
impl ActiveModelBehavior for ActiveModel {}
