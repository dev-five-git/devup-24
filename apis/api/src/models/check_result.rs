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
    /// Monitor status right after this check (up, pending, down, maintenance). Colours the 최근 30회 확인 bars: a failure before the monitor is confirmed down is pending. null on rows written before this column. Text because an enum column rebuilds the table on SQLite.
    pub status: Option<String>,
    /// What screens show for this check (SCR-04 최근 확인 기록 내용): 실패 이유 문구 for a failure, the result for a success. message keeps the raw detail. null on rows written before this column.
    pub summary: Option<String>,
    /// Batch-job signals: the msg the job sent with its push (SCR-04-3 받은 신호 메시지, e.g. 백업 완료), at most 200 characters.
    pub note: Option<String>,
    /// Batch-job signals: how long the job ran, from the push's ping (seconds; SCR-04-3 소요 시간).
    pub duration_seconds: Option<i32>,
    /// The first 200 characters of what was received, when its text or JSON value was not as expected (FR-010). Nullable so SQLite adds it without a table rebuild.
    pub received: Option<String>,
    /// DNS: '203.0.113.7 → 203.0.113.10', only when the answer is not the one before (FR-014).
    pub value_change: Option<String>,
    #[sea_orm(belongs_to, from = "monitor_id", to = "id")]
    pub monitor: HasOne<super::monitor::Entity>,
}

// Index definitions (SeaORM uses Statement builders externally)
// monitor_id__checked_at on [monitor_id, checked_at]
impl ActiveModelBehavior for ActiveModel {}
