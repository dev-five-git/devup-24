use sea_orm::entity::prelude::*;

/// The targets settled when the turn began; they do not change until it ends.
#[sea_orm::model]
#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "maintenance_turn_monitor")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub maintenance_turn_id: i32,
    #[sea_orm(primary_key, auto_increment = false)]
    pub monitor_id: i32,
    #[sea_orm(belongs_to, from = "maintenance_turn_id", to = "id")]
    pub maintenance_turn: HasOne<super::maintenance_turn::Entity>,
    #[sea_orm(belongs_to, from = "monitor_id", to = "id")]
    pub monitor: HasOne<super::monitor::Entity>,
}

// Index definitions (SeaORM uses Statement builders externally)
// (unnamed) on [maintenance_turn_id]
// (unnamed) on [monitor_id]
impl ActiveModelBehavior for ActiveModel {}
