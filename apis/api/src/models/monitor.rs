use sea_orm::entity::prelude::*;
use serde::{Deserialize, Serialize};

#[derive(
    Debug, Clone, PartialEq, Eq, EnumIter, DeriveActiveEnum, Serialize, Deserialize, vespera::Schema,
)]
#[serde(rename_all = "camelCase")]
#[sea_orm(
    rs_type = "String",
    db_type = "Enum",
    enum_name = "monitor_monitor_kind"
)]
pub enum MonitorKind {
    #[sea_orm(string_value = "http")]
    Http,
    #[sea_orm(string_value = "json")]
    Json,
    #[sea_orm(string_value = "ping")]
    Ping,
    #[sea_orm(string_value = "port")]
    Port,
    #[sea_orm(string_value = "dns")]
    Dns,
    #[sea_orm(string_value = "heartbeat")]
    Heartbeat,
}

#[derive(
    Debug, Clone, PartialEq, Eq, EnumIter, DeriveActiveEnum, Serialize, Deserialize, vespera::Schema,
)]
#[serde(rename_all = "camelCase")]
#[sea_orm(
    rs_type = "String",
    db_type = "Enum",
    enum_name = "monitor_monitor_status"
)]
pub enum MonitorStatus {
    #[sea_orm(string_value = "pending")]
    Pending,
    #[sea_orm(string_value = "up")]
    Up,
    #[sea_orm(string_value = "down")]
    Down,
    #[sea_orm(string_value = "maintenance")]
    Maintenance,
    #[sea_orm(string_value = "paused")]
    Paused,
}

#[derive(
    Debug, Clone, PartialEq, Eq, EnumIter, DeriveActiveEnum, Serialize, Deserialize, vespera::Schema,
)]
#[serde(rename_all = "camelCase")]
#[sea_orm(
    rs_type = "String",
    db_type = "Enum",
    enum_name = "monitor_http_method"
)]
pub enum HttpMethod {
    #[sea_orm(string_value = "get")]
    Get,
    #[sea_orm(string_value = "post")]
    Post,
    #[sea_orm(string_value = "put")]
    Put,
    #[sea_orm(string_value = "patch")]
    Patch,
    #[sea_orm(string_value = "delete")]
    Delete,
    #[sea_orm(string_value = "head")]
    Head,
}

#[derive(
    Debug, Clone, PartialEq, Eq, EnumIter, DeriveActiveEnum, Serialize, Deserialize, vespera::Schema,
)]
#[serde(rename_all = "camelCase")]
#[sea_orm(
    rs_type = "String",
    db_type = "Enum",
    enum_name = "monitor_dns_record_type"
)]
pub enum DnsRecordType {
    #[sea_orm(string_value = "a")]
    A,
    #[sea_orm(string_value = "aaaa")]
    Aaaa,
    #[sea_orm(string_value = "cname")]
    Cname,
    #[sea_orm(string_value = "mx")]
    Mx,
    #[sea_orm(string_value = "ns")]
    Ns,
    #[sea_orm(string_value = "txt")]
    Txt,
}

/// A monitored target (SCR-04, SCR-05). Kind-specific settings are nullable typed columns.
#[sea_orm::model]
#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "monitor")]
pub struct Model {
    #[sea_orm(primary_key)]
    pub id: i32,
    #[sea_orm(indexed)]
    pub customer_id: i32,
    pub name: String,
    pub kind: MonitorKind,
    /// URL for http/json, host for ping/port/dns, null for heartbeat.
    pub target: Option<String>,
    pub port: Option<i32>,
    #[sea_orm(default_value = 60)]
    pub interval_seconds: i32,
    #[sea_orm(default_value = 30)]
    pub timeout_seconds: i32,
    #[sea_orm(default_value = 3)]
    pub failure_threshold: i32,
    #[sea_orm(default_value = 2)]
    pub recovery_threshold: i32,
    /// null = do not repeat alerts while down.
    pub renotify_minutes: Option<i32>,
    #[sea_orm(indexed, default_value = "pending")]
    pub status: MonitorStatus,
    #[sea_orm(default_value = 0)]
    pub consecutive_failures: i32,
    #[sea_orm(default_value = 0)]
    pub consecutive_successes: i32,
    pub http_method: Option<HttpMethod>,
    /// e.g. 200-299,301
    pub accepted_status_codes: Option<String>,
    pub max_redirects: Option<i32>,
    pub request_headers: Option<Json>,
    pub request_body: Option<String>,
    #[sea_orm(default_value = false)]
    pub ignore_tls_errors: bool,
    /// e.g. [30,14,7]
    pub cert_expiry_alert_days: Option<Json>,
    /// Web monitor: text to look for in the response body (SCR-05-2-2).
    pub keyword: Option<String>,
    /// true = healthy when the keyword is NOT found; null/false = healthy when found. Nullable so SQLite adds it without a table rebuild.
    pub keyword_absent: Option<bool>,
    /// null/false = case-insensitive.
    pub keyword_case_sensitive: Option<bool>,
    pub json_path: Option<String>,
    pub json_expected: Option<String>,
    /// SCR-05-3 비교 방법: eq, ne, contains, gt or lt (none means eq). Text, not an enum, so adding it never rebuilds the SQLite table.
    pub json_operator: Option<String>,
    pub dns_record_type: Option<DnsRecordType>,
    pub dns_resolver: Option<String>,
    pub dns_expected: Option<String>,
    /// DNS: what the last lookup answered, to tell a change from (FR-014). null until the first answer, and after an edit asks for something else.
    pub dns_answers: Option<Json>,
    /// SCR-05-5-3 보낼 횟수: pings sent per check (1~5); any reply passes. None means 1.
    pub ping_count: Option<i32>,
    /// Push token for batch-job (heartbeat) monitors.
    #[sea_orm(unique)]
    pub heartbeat_token: Option<String>,
    pub description: Option<String>,
    pub last_checked_at: Option<DateTimeWithTimeZone>,
    pub last_latency_ms: Option<i32>,
    pub cert_expires_at: Option<DateTimeWithTimeZone>,
    /// Smallest expiry threshold (days) already alerted for the current certificate; reset when renewed.
    pub cert_alerted_days: Option<i32>,
    #[sea_orm(default_value = "NOW()")]
    pub created_at: DateTimeWithTimeZone,
    pub updated_at: Option<DateTimeWithTimeZone>,
    /// Who issued the current certificate (organization, else common name), e.g. Let's Encrypt (SCR-04 인증서 만료 card).
    pub cert_issuer: Option<String>,
    #[sea_orm(belongs_to, from = "customer_id", to = "id")]
    pub customer: HasOne<super::customer::Entity>,
    #[sea_orm(has_many)]
    pub check_summaries: HasMany<super::check_summary::Entity>,
    #[sea_orm(has_many)]
    pub status_page_monitors: HasMany<super::status_page_monitor::Entity>,
    #[sea_orm(has_many, via = "status_page_monitor")]
    pub status_pages_via_status_page_monitor: HasMany<super::status_page::Entity>,
    #[sea_orm(has_many)]
    pub incidents: HasMany<super::incident::Entity>,
    #[sea_orm(has_many)]
    pub monitor_tags: HasMany<super::monitor_tag::Entity>,
    #[sea_orm(has_many, via = "monitor_tag")]
    pub tags_via_monitor_tag: HasMany<super::tag::Entity>,
    #[sea_orm(has_many)]
    pub maintenance_monitors: HasMany<super::maintenance_monitor::Entity>,
    #[sea_orm(has_many, via = "maintenance_monitor")]
    pub maintenances_via_maintenance_monitor: HasMany<super::maintenance::Entity>,
    #[sea_orm(has_many)]
    pub monitor_channels: HasMany<super::monitor_channel::Entity>,
    #[sea_orm(has_many, via = "monitor_channel")]
    pub notification_channels_via_monitor_channel: HasMany<super::notification_channel::Entity>,
    #[sea_orm(has_many)]
    pub monitor_events: HasMany<super::monitor_event::Entity>,
    #[sea_orm(has_many)]
    pub status_notice_monitors: HasMany<super::status_notice_monitor::Entity>,
    #[sea_orm(has_many, via = "status_notice_monitor")]
    pub status_notices_via_status_notice_monitor: HasMany<super::status_notice::Entity>,
    #[sea_orm(has_many)]
    pub notification_logs: HasMany<super::notification_log::Entity>,
    #[sea_orm(has_many)]
    pub check_results: HasMany<super::check_result::Entity>,
    #[sea_orm(has_many)]
    pub maintenance_turn_monitors: HasMany<super::maintenance_turn_monitor::Entity>,
    #[sea_orm(has_many, via = "maintenance_turn_monitor")]
    pub maintenance_turns_via_maintenance_turn_monitor: HasMany<super::maintenance_turn::Entity>,
}

// Index definitions (SeaORM uses Statement builders externally)
// (unnamed) on [customer_id]
// (unnamed) on [status]
impl ActiveModelBehavior for ActiveModel {}
