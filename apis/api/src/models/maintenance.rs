use sea_orm::entity::prelude::*;

/// 점검 일정 (SCR-10, FR-037, FR-038): once, or every week on some days.
#[sea_orm::model]
#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "maintenance")]
pub struct Model {
    #[sea_orm(primary_key)]
    pub id: i32,
    #[sea_orm(indexed)]
    pub customer_id: i32,
    pub title: String,
    pub description: Option<String>,
    /// IANA zone the times below are meant in, and shown in.
    pub timezone: String,
    /// 한 번: from here to ends_at. Null when it repeats.
    pub starts_at: Option<DateTimeWithTimeZone>,
    pub ends_at: Option<DateTimeWithTimeZone>,
    /// 요일마다: 1 (월) to 7 (일). Null when it is once.
    pub weekdays: Option<Json>,
    /// 요일마다: '03:00' on the clocks of timezone.
    pub start_time: Option<String>,
    /// 요일마다: how long a turn takes.
    pub length_minutes: Option<i32>,
    /// 요일마다: the first day a turn may begin.
    pub repeat_from: Option<Date>,
    /// 반복 끝 (선택): the last one.
    pub repeat_until: Option<Date>,
    /// 이번만 건너뛰기: the days ('2027-01-03') that are left out.
    pub skipped: Option<Json>,
    /// 태그로 고르기: the targets are those of maintenance_tag when a turn begins.
    #[sea_orm(default_value = false)]
    pub by_tag: bool,
    /// 며칠 전부터 알리기, 1 to 30.
    #[sea_orm(default_value = 7)]
    pub notice_days: i32,
    /// 취소: no turn begins any more. The one going on runs to its end, and the ended ones stay for 30 days.
    #[sea_orm(indexed)]
    pub cancelled_at: Option<DateTimeWithTimeZone>,
    #[sea_orm(default_value = "NOW()")]
    pub created_at: DateTimeWithTimeZone,
    pub updated_at: Option<DateTimeWithTimeZone>,
    #[sea_orm(belongs_to, from = "customer_id", to = "id")]
    pub customer: HasOne<super::customer::Entity>,
    #[sea_orm(has_many)]
    pub maintenance_pages: HasMany<super::maintenance_page::Entity>,
    #[sea_orm(has_many, via = "maintenance_page")]
    pub status_pages_via_maintenance_page: HasMany<super::status_page::Entity>,
    #[sea_orm(has_many)]
    pub maintenance_tags: HasMany<super::maintenance_tag::Entity>,
    #[sea_orm(has_many, via = "maintenance_tag")]
    pub tags_via_maintenance_tag: HasMany<super::tag::Entity>,
    #[sea_orm(has_many)]
    pub maintenance_monitors: HasMany<super::maintenance_monitor::Entity>,
    #[sea_orm(has_many, via = "maintenance_monitor")]
    pub monitors_via_maintenance_monitor: HasMany<super::monitor::Entity>,
    #[sea_orm(has_many)]
    pub maintenance_turns: HasMany<super::maintenance_turn::Entity>,
}

// Index definitions (SeaORM uses Statement builders externally)
// (unnamed) on [customer_id]
// (unnamed) on [cancelled_at]
impl ActiveModelBehavior for ActiveModel {}
