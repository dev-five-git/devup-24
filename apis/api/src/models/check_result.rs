use sea_orm::entity::prelude::*;

/// One row per check run. Pruned by retention setting.
#[sea_orm::model]
#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "check_result")]
pub struct Model {
    #[sea_orm(primary_key)]
    pub id: i64,
    pub monitor_id: i32,
    pub checked_at: DateTimeWithTimeZone,
    pub ok: bool,
    pub latency_ms: Option<i32>,
    pub status_code: Option<i32>,
    pub message: Option<String>,
    #[sea_orm(default_value = false)]
    pub in_maintenance: bool,
    #[sea_orm(belongs_to, from = "monitor_id", to = "id")]
    pub monitor: HasOne<super::monitor::Entity>,
}

// Index definitions (SeaORM uses Statement builders externally)
// monitor_id__checked_at on [monitor_id, checked_at]
impl ActiveModelBehavior for ActiveModel {}
