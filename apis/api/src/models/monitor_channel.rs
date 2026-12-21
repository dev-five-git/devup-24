use sea_orm::entity::prelude::*;

#[sea_orm::model]
#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "monitor_channel")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub monitor_id: i32,
    #[sea_orm(primary_key, auto_increment = false)]
    pub channel_id: i32,
    #[sea_orm(belongs_to, from = "monitor_id", to = "id")]
    pub monitor: HasOne<super::monitor::Entity>,
    #[sea_orm(belongs_to, from = "channel_id", to = "id")]
    pub channel: HasOne<super::notification_channel::Entity>,
}

// Index definitions (SeaORM uses Statement builders externally)
// (unnamed) on [monitor_id]
// (unnamed) on [channel_id]
impl ActiveModelBehavior for ActiveModel {}
