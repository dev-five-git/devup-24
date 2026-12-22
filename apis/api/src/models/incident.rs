use sea_orm::entity::prelude::*;

/// Down period of a monitor (SCR-06).
#[sea_orm::model]
#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "incident")]
pub struct Model {
    #[sea_orm(primary_key)]
    pub id: i32,
    pub monitor_id: i32,
    pub started_at: DateTimeWithTimeZone,
    #[sea_orm(indexed)]
    pub resolved_at: Option<DateTimeWithTimeZone>,
    /// true = 감시 중지로 종료 (FR-018): the monitor was paused during it, so resolved_at is the pause; null/false = it recovered. Nullable so SQLite adds it without a table rebuild.
    pub closed_by_pause: Option<bool>,
    /// true = 점검 시작으로 종료 (FR-037): a 점검 began during it, so resolved_at is that moment. Nullable so SQLite adds it without a table rebuild.
    pub closed_by_maintenance: Option<bool>,
    pub cause: Option<String>,
    /// Operator memo (SCR-06-2).
    pub note: Option<String>,
    pub last_notified_at: Option<DateTimeWithTimeZone>,
    #[sea_orm(default_value = "NOW()")]
    pub created_at: DateTimeWithTimeZone,
    pub updated_at: Option<DateTimeWithTimeZone>,
    #[sea_orm(belongs_to, from = "monitor_id", to = "id")]
    pub monitor: HasOne<super::monitor::Entity>,
    #[sea_orm(has_many)]
    pub notification_logs: HasMany<super::notification_log::Entity>,
}

// Index definitions (SeaORM uses Statement builders externally)
// monitor_id__started_at on [monitor_id, started_at]
// (unnamed) on [resolved_at]
impl ActiveModelBehavior for ActiveModel {}
