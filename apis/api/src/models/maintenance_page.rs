use sea_orm::entity::prelude::*;

/// 알릴 상태 페이지.
#[sea_orm::model]
#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "maintenance_page")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub maintenance_id: i32,
    #[sea_orm(primary_key, auto_increment = false)]
    pub status_page_id: i32,
    #[sea_orm(belongs_to, from = "maintenance_id", to = "id")]
    pub maintenance: HasOne<super::maintenance::Entity>,
    #[sea_orm(belongs_to, from = "status_page_id", to = "id")]
    pub status_page: HasOne<super::status_page::Entity>,
}

// Index definitions (SeaORM uses Statement builders externally)
// (unnamed) on [maintenance_id]
// (unnamed) on [status_page_id]
impl ActiveModelBehavior for ActiveModel {}
