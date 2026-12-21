use sea_orm::entity::prelude::*;

#[sea_orm::model]
#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "status_page_monitor")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub status_page_id: i32,
    #[sea_orm(primary_key, auto_increment = false)]
    pub monitor_id: i32,
    pub display_name: Option<String>,
    pub group_name: Option<String>,
    #[sea_orm(default_value = 0)]
    pub sort_order: i32,
    #[sea_orm(belongs_to, from = "status_page_id", to = "id")]
    pub status_page: HasOne<super::status_page::Entity>,
    #[sea_orm(belongs_to, from = "monitor_id", to = "id")]
    pub monitor: HasOne<super::monitor::Entity>,
}

// Index definitions (SeaORM uses Statement builders externally)
// (unnamed) on [status_page_id]
// (unnamed) on [monitor_id]
impl ActiveModelBehavior for ActiveModel {}
