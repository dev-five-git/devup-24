use sea_orm::entity::prelude::*;

/// One 회차 that began: what was planned, and when it really ended.
#[sea_orm::model]
#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "maintenance_turn")]
pub struct Model {
    #[sea_orm(primary_key)]
    pub id: i32,
    #[sea_orm(indexed)]
    pub maintenance_id: i32,
    /// The day it began, in the schedule's zone. One turn a day at most.
    pub day: Date,
    /// As it was then: a later change of the schedule does not rewrite it.
    pub title: String,
    pub description: Option<String>,
    pub starts_at: DateTimeWithTimeZone,
    /// 예정 15:00까지.
    pub planned_end: DateTimeWithTimeZone,
    /// planned_end, or later after [30분 늘리기]. Once ended_at is set: when it was to end last.
    pub ends_at: DateTimeWithTimeZone,
    /// When it really ended, with [지금 끝내기] or by itself. Null while it goes on.
    #[sea_orm(indexed)]
    pub ended_at: Option<DateTimeWithTimeZone>,
    #[sea_orm(belongs_to, from = "maintenance_id", to = "id")]
    pub maintenance: HasOne<super::maintenance::Entity>,
    #[sea_orm(has_many)]
    pub maintenance_turn_monitors: HasMany<super::maintenance_turn_monitor::Entity>,
    #[sea_orm(has_many, via = "maintenance_turn_monitor")]
    pub monitors_via_maintenance_turn_monitor: HasMany<super::monitor::Entity>,
}

// Index definitions (SeaORM uses Statement builders externally)
// (unnamed) on [maintenance_id]
// (unnamed) on [ended_at]

/// Composite unique constraints — declare in migrations or use Statement builder.
pub const COMPOSITE_UNIQUES: &[&[&str]] = &[
    &["maintenance_id", "day"], // maintenance_id__day
];
impl ActiveModelBehavior for ActiveModel {}
