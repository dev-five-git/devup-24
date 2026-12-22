use sea_orm::entity::prelude::*;

/// Per-customer monitor tags (SCR-03-3 filter).
#[sea_orm::model]
#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "tag")]
pub struct Model {
    #[sea_orm(primary_key)]
    pub id: i32,
    #[sea_orm(indexed)]
    pub customer_id: i32,
    pub name: String,
    #[sea_orm(default_value = "NOW()")]
    pub created_at: DateTimeWithTimeZone,
    #[sea_orm(belongs_to, from = "customer_id", to = "id")]
    pub customer: HasOne<super::customer::Entity>,
    #[sea_orm(has_many)]
    pub monitor_tags: HasMany<super::monitor_tag::Entity>,
    #[sea_orm(has_many, via = "monitor_tag")]
    pub monitors_via_monitor_tag: HasMany<super::monitor::Entity>,
    #[sea_orm(has_many)]
    pub maintenance_tags: HasMany<super::maintenance_tag::Entity>,
    #[sea_orm(has_many, via = "maintenance_tag")]
    pub maintenances_via_maintenance_tag: HasMany<super::maintenance::Entity>,
}

// Index definitions (SeaORM uses Statement builders externally)
// (unnamed) on [customer_id]

/// Composite unique constraints — declare in migrations or use Statement builder.
pub const COMPOSITE_UNIQUES: &[&[&str]] = &[
    &["customer_id", "name"], // customer_id__name
];
impl ActiveModelBehavior for ActiveModel {}
