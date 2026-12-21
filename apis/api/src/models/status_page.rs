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
    #[sea_orm(default_value = true)]
    pub is_published: bool,
    #[sea_orm(default_value = "NOW()")]
    pub created_at: DateTimeWithTimeZone,
    pub updated_at: Option<DateTimeWithTimeZone>,
    #[sea_orm(belongs_to, from = "customer_id", to = "id")]
    pub customer: HasOne<super::customer::Entity>,
    #[sea_orm(has_many)]
    pub status_notices: HasMany<super::status_notice::Entity>,
    #[sea_orm(has_many)]
    pub status_page_monitors: HasMany<super::status_page_monitor::Entity>,
    #[sea_orm(has_many, via = "status_page_monitor")]
    pub monitors_via_status_page_monitor: HasMany<super::monitor::Entity>,
}

// Index definitions (SeaORM uses Statement builders externally)
// (unnamed) on [customer_id]
impl ActiveModelBehavior for ActiveModel {}
