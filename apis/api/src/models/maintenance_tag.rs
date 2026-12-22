use sea_orm::entity::prelude::*;

#[sea_orm::model]
#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "maintenance_tag")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub maintenance_id: i32,
    #[sea_orm(primary_key, auto_increment = false)]
    pub tag_id: i32,
    #[sea_orm(belongs_to, from = "maintenance_id", to = "id")]
    pub maintenance: HasOne<super::maintenance::Entity>,
    #[sea_orm(belongs_to, from = "tag_id", to = "id")]
    pub tag: HasOne<super::tag::Entity>,
}

// Index definitions (SeaORM uses Statement builders externally)
// (unnamed) on [maintenance_id]
// (unnamed) on [tag_id]
impl ActiveModelBehavior for ActiveModel {}
