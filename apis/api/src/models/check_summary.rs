use sea_orm::entity::prelude::*;

/// Checks added up per 15 minutes of UTC, so any time zone's day is cut exactly (FR-045). Written with each check_result and kept for two years, after the checks themselves are gone.
#[sea_orm::model]
#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "check_summary")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub monitor_id: i32,
    /// Unix time / 900: the number of the 15 minutes. A number, not a time, so both databases group and compare it alike.
    #[sea_orm(primary_key, auto_increment = false)]
    pub quarter: i64,
    /// Successful checks outside maintenance.
    #[sea_orm(default_value = 0)]
    pub ok: i32,
    /// Failed checks outside maintenance.
    #[sea_orm(default_value = 0)]
    pub failed: i32,
    /// Checks in maintenance: they mark the day 점검 and do not count for or against 가용률.
    #[sea_orm(default_value = 0)]
    pub maintenance: i32,
    /// Milliseconds of the successful checks that measured one; the average is latency_sum / latency_count.
    #[sea_orm(default_value = 0)]
    pub latency_sum: i64,
    #[sea_orm(default_value = 0)]
    pub latency_count: i32,
    #[sea_orm(belongs_to, from = "monitor_id", to = "id")]
    pub monitor: HasOne<super::monitor::Entity>,
}

impl ActiveModelBehavior for ActiveModel {}
