use sea_orm::entity::prelude::*;

#[sea_orm::model]
#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "status_notice_monitor")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub status_notice_id: i32,
    #[sea_orm(primary_key, auto_increment = false)]
    pub monitor_id: i32,
    #[sea_orm(belongs_to, from = "status_notice_id", to = "id")]
    pub status_notice: HasOne<super::status_notice::Entity>,
    #[sea_orm(belongs_to, from = "monitor_id", to = "id")]
    pub monitor: HasOne<super::monitor::Entity>,
}

// Index definitions (SeaORM uses Statement builders externally)
// (unnamed) on [status_notice_id]
// (unnamed) on [monitor_id]
impl ActiveModelBehavior for ActiveModel {}
