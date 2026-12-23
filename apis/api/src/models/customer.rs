use sea_orm::entity::prelude::*;

/// Tenant grouping of monitors, channels and status pages (SCR-03-5, SCR-11). One default customer is created at setup.
#[sea_orm::model]
#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "customer")]
pub struct Model {
    #[sea_orm(primary_key)]
    pub id: i32,
    #[sea_orm(unique)]
    pub name: String,
    pub description: Option<String>,
    /// IANA time zone its screens show (FR-044). null uses the install's.
    pub timezone: Option<String>,
    #[sea_orm(default_value = false)]
    pub is_default: bool,
    #[sea_orm(default_value = "NOW()")]
    pub created_at: DateTimeWithTimeZone,
    pub updated_at: Option<DateTimeWithTimeZone>,
    #[sea_orm(has_many)]
    pub monitors: HasMany<super::monitor::Entity>,
    #[sea_orm(has_many)]
    pub maintenances: HasMany<super::maintenance::Entity>,
    #[sea_orm(has_many)]
    pub api_keys: HasMany<super::api_key::Entity>,
    #[sea_orm(has_many)]
    pub system_events: HasMany<super::system_event::Entity>,
    #[sea_orm(has_many)]
    pub notification_channels: HasMany<super::notification_channel::Entity>,
    #[sea_orm(has_many)]
    pub status_pages: HasMany<super::status_page::Entity>,
    #[sea_orm(has_many)]
    pub monitor_events: HasMany<super::monitor_event::Entity>,
    #[sea_orm(has_many)]
    pub tags: HasMany<super::tag::Entity>,
}

impl ActiveModelBehavior for ActiveModel {}
