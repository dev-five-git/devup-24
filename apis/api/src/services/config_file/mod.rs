//! 설정 파일 (FR-042): the settings of one customer as a file. What points at another thing in the file
//! does so by the `id` it has there, since two monitors may have the same name. The names are those
//! of /api/v1.

pub mod apply;
pub mod plan;
mod read;

pub use read::{MAX_BODY, read, refused};

use std::collections::{BTreeMap, HashMap};

use chrono::{DateTime, Utc};
use sea_orm::{ColumnTrait, ConnectionTrait, EntityTrait, QueryFilter, QueryOrder};
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::engine::check::{JsonOperator, KeywordRule};
use crate::error::ApiError;
use crate::models::monitor::{self, DnsRecordType, HttpMethod, MonitorKind, MonitorStatus};
use crate::models::{
    customer, monitor_channel, monitor_tag, notification_channel, status_page, status_page_monitor,
    tag,
};
use crate::notify::kind::ChannelKind;
use crate::notify::naver_works;
use crate::routes::api::maintenances::{self, Repeat};
use crate::services::headers::{self, MissingHeader};
use crate::services::secrets::{self, Secret};

/// Of the file, not of Devup24: a file of a version that is not newer can be read.
pub const FORMAT: u32 = 1;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ConfigFile {
    pub format: u32,
    /// For people: "Devup24 0.4.0".
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub made_by: Option<String>,
    pub customer: Owner,
    #[serde(default)]
    pub tags: Vec<String>,
    #[serde(default)]
    pub channels: Vec<Channel>,
    #[serde(default)]
    pub monitors: Vec<Monitor>,
    #[serde(default)]
    pub status_pages: Vec<Page>,
    #[serde(default)]
    pub maintenances: Vec<Maintenance>,
}

impl ConfigFile {
    /// Of a customer that is not there yet.
    fn none() -> Self {
        Self {
            format: FORMAT,
            made_by: None,
            customer: Owner {
                name: String::new(),
                timezone: None,
            },
            tags: Vec::new(),
            channels: Vec::new(),
            monitors: Vec::new(),
            status_pages: Vec::new(),
            maintenances: Vec::new(),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Owner {
    pub name: String,
    /// The one in use, also when it is that of the install: another server may have another.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub timezone: Option<String>,
}

/// A secret of a channel that is not in the file.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum MissingOfChannel {
    WebhookUrl,
    ClientSecret,
    PrivateKey,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Channel {
    pub id: i32,
    pub name: String,
    pub kind: ChannelKind,
    #[serde(default)]
    pub is_default: bool,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub email_to: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub webhook_url: Option<String>,
    /// 웹훅: every value is a secret.
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub request_headers: BTreeMap<String, String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub missing_headers: Vec<MissingHeader>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub naver_works: Option<Works>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub missing: Vec<MissingOfChannel>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Works {
    pub client_id: String,
    pub service_account: String,
    pub bot_id: String,
    pub channel_id: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub client_secret: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub private_key: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Monitor {
    pub id: i32,
    pub name: String,
    pub kind: MonitorKind,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub target: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub port: Option<i32>,
    pub interval_seconds: i32,
    pub timeout_seconds: i32,
    pub failure_threshold: i32,
    pub recovery_threshold: i32,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub renotify_minutes: Option<i32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub http_method: Option<HttpMethod>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub accepted_status_codes: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub max_redirects: Option<i32>,
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub request_headers: BTreeMap<String, String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub request_body: Option<String>,
    #[serde(default)]
    pub ignore_tls_errors: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cert_expiry_alert_days: Option<Vec<i32>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub keyword: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub keyword_rule: Option<KeywordRule>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub keyword_case_sensitive: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub json_path: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub json_operator: Option<JsonOperator>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub json_expected: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub dns_record_type: Option<DnsRecordType>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub dns_resolver: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub dns_expected: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ping_count: Option<i32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub description: Option<String>,
    /// 일시 정지.
    #[serde(default)]
    pub paused: bool,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub tags: Vec<String>,
    /// Channels, by their `id` in the file.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub channels: Vec<i32>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub missing: Vec<MissingHeader>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum MissingOfPage {
    Password,
}

const fn yes() -> bool {
    true
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Page {
    pub slug: String,
    pub title: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub description: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub language: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub timezone: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub footer: Option<String>,
    /// 'Powered by Devup24' 보이기.
    pub powered_by: bool,
    /// 게시. A file of v0.4.0 says nothing of it: published.
    #[serde(default = "yes")]
    pub is_published: bool,
    #[serde(default)]
    pub is_private: bool,
    /// What a password is compared with; the password itself is kept nowhere.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub password_hash: Option<String>,
    /// The picture is not in the file: it is uploaded again.
    #[serde(default)]
    pub has_logo: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub logo_alt: Option<String>,
    /// In display order.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub monitors: Vec<Shown>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub missing: Vec<MissingOfPage>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Shown {
    /// By its `id` in the file.
    pub monitor: i32,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub display_name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub group_name: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Maintenance {
    pub title: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub description: Option<String>,
    pub timezone: String,
    /// 한 번: "2026-12-27T03:00" on the clocks of timezone.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub starts: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ends: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub repeat: Option<Repeat>,
    pub notice_days: i32,
    pub by_tag: bool,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub tags: Vec<String>,
    /// By their `id` in the file.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub monitors: Vec<i32>,
    /// By slug.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub pages: Vec<String>,
}

fn channel(c: notification_channel::Model, with_secrets: bool) -> Channel {
    let kind = ChannelKind::of(&c);
    let mut out = Channel {
        id: c.id,
        name: c.name,
        kind,
        is_default: c.is_default,
        email_to: Vec::new(),
        webhook_url: None,
        request_headers: BTreeMap::new(),
        missing_headers: Vec::new(),
        naver_works: None,
        missing: Vec::new(),
    };
    match kind {
        ChannelKind::Email => {
            out.email_to = c.config["to"]
                .as_array()
                .into_iter()
                .flatten()
                .filter_map(Value::as_str)
                .map(str::to_string)
                .collect();
        }
        ChannelKind::Slack | ChannelKind::Jandi | ChannelKind::Webhook => {
            let stored = c.config["webhookUrl"].as_str().unwrap_or_default();
            // One this key does not open has nothing to give either.
            out.webhook_url = with_secrets
                .then(|| secrets::open(Secret::Webhook, stored).ok())
                .flatten();
            if out.webhook_url.is_none() {
                out.missing = vec![MissingOfChannel::WebhookUrl];
            }
            (out.request_headers, out.missing_headers) =
                headers::all_for_file(c.config.get("requestHeaders"), with_secrets);
        }
        ChannelKind::NaverWorks => {
            let saved = naver_works::saved(&c.config);
            let opened = with_secrets
                .then(|| naver_works::open_secrets(&c.config).ok())
                .flatten();
            if opened.is_none() {
                out.missing = vec![MissingOfChannel::ClientSecret, MissingOfChannel::PrivateKey];
            }
            let (client_secret, private_key) = opened.unzip();
            out.naver_works = Some(Works {
                client_id: saved.client_id,
                service_account: saved.service_account,
                bot_id: saved.bot_id,
                channel_id: saved.channel_id,
                client_secret,
                private_key,
            });
        }
    }
    out
}

fn monitor(
    m: monitor::Model,
    tags: Vec<String>,
    channels: Vec<i32>,
    with_secrets: bool,
) -> Monitor {
    let (request_headers, missing) = headers::for_file(m.request_headers.as_ref(), with_secrets);
    Monitor {
        id: m.id,
        name: m.name,
        kind: m.kind,
        target: m.target,
        port: m.port,
        interval_seconds: m.interval_seconds,
        timeout_seconds: m.timeout_seconds,
        failure_threshold: m.failure_threshold,
        recovery_threshold: m.recovery_threshold,
        renotify_minutes: m.renotify_minutes,
        http_method: m.http_method,
        accepted_status_codes: m.accepted_status_codes,
        max_redirects: m.max_redirects,
        request_headers,
        request_body: m.request_body,
        ignore_tls_errors: m.ignore_tls_errors,
        cert_expiry_alert_days: m
            .cert_expiry_alert_days
            .and_then(|days| serde_json::from_value(days).ok()),
        keyword_rule: m
            .keyword
            .is_some()
            .then(|| KeywordRule::from_absent(m.keyword_absent)),
        keyword: m.keyword,
        keyword_case_sensitive: m.keyword_case_sensitive,
        json_path: m.json_path,
        json_operator: JsonOperator::parse(m.json_operator.as_deref()),
        json_expected: m.json_expected,
        dns_record_type: m.dns_record_type,
        dns_resolver: m.dns_resolver,
        dns_expected: m.dns_expected,
        ping_count: m.ping_count,
        description: m.description,
        paused: m.status == MonitorStatus::Paused,
        tags,
        channels,
        missing,
    }
}

fn page(p: status_page::Model, monitors: Vec<Shown>, with_secrets: bool) -> Page {
    let is_private = p.is_private == Some(true);
    let password_hash = p.password_hash.filter(|_| is_private && with_secrets);
    Page {
        slug: p.slug,
        title: p.title,
        description: p.description,
        language: p.language,
        timezone: p.timezone,
        footer: p.footer,
        powered_by: p.powered_by_hidden != Some(true),
        is_published: p.is_published,
        is_private,
        missing: (is_private && password_hash.is_none())
            .then_some(MissingOfPage::Password)
            .into_iter()
            .collect(),
        password_hash,
        has_logo: p.logo_url.is_some(),
        logo_alt: p.logo_alt,
        monitors,
    }
}

/// Everything of the customer that a file holds. Left out: what happened (확인 기록, 장애 이력, 공지),
/// API 키, 자체 도메인, the 신호 주소 of a batch job, the picture of a logo and a 점검 that is over.
pub async fn collect<C: ConnectionTrait>(
    db: &C,
    owner: &customer::Model,
    timezone: String,
    with_secrets: bool,
    now: DateTime<Utc>,
) -> Result<ConfigFile, ApiError> {
    let tags = tag::Entity::find()
        .filter(tag::Column::CustomerId.eq(owner.id))
        .order_by_asc(tag::Column::Name)
        .all(db)
        .await?;
    let monitors = monitor::Entity::find()
        .filter(monitor::Column::CustomerId.eq(owner.id))
        .order_by_asc(monitor::Column::Id)
        .all(db)
        .await?;
    let ids: Vec<i32> = monitors.iter().map(|m| m.id).collect();
    let names: HashMap<i32, &str> = tags.iter().map(|t| (t.id, t.name.as_str())).collect();
    let mut tagged: HashMap<i32, Vec<String>> = HashMap::new();
    for link in monitor_tag::Entity::find()
        .filter(monitor_tag::Column::MonitorId.is_in(ids.clone()))
        .all(db)
        .await?
    {
        if let Some(name) = names.get(&link.tag_id) {
            tagged
                .entry(link.monitor_id)
                .or_default()
                .push((*name).to_string());
        }
    }
    let mut told: HashMap<i32, Vec<i32>> = HashMap::new();
    for link in monitor_channel::Entity::find()
        .filter(monitor_channel::Column::MonitorId.is_in(ids))
        .order_by_asc(monitor_channel::Column::ChannelId)
        .all(db)
        .await?
    {
        told.entry(link.monitor_id)
            .or_default()
            .push(link.channel_id);
    }
    let pages = status_page::Entity::find()
        .filter(status_page::Column::CustomerId.eq(owner.id))
        .order_by_asc(status_page::Column::Id)
        .all(db)
        .await?;
    let slugs: HashMap<i32, String> = pages.iter().map(|p| (p.id, p.slug.clone())).collect();
    let mut shown: HashMap<i32, Vec<Shown>> = HashMap::new();
    for row in status_page_monitor::Entity::find()
        .filter(status_page_monitor::Column::StatusPageId.is_in(slugs.keys().copied()))
        .order_by_asc(status_page_monitor::Column::SortOrder)
        .all(db)
        .await?
    {
        shown.entry(row.status_page_id).or_default().push(Shown {
            monitor: row.monitor_id,
            display_name: row.display_name,
            group_name: row.group_name,
        });
    }
    Ok(ConfigFile {
        format: FORMAT,
        made_by: Some(format!("Devup24 {}", env!("CARGO_PKG_VERSION"))),
        customer: Owner {
            name: owner.name.clone(),
            timezone: Some(timezone),
        },
        channels: notification_channel::Entity::find()
            .filter(notification_channel::Column::CustomerId.eq(owner.id))
            .order_by_asc(notification_channel::Column::Id)
            .all(db)
            .await?
            .into_iter()
            .map(|c| channel(c, with_secrets))
            .collect(),
        monitors: monitors
            .into_iter()
            .map(|m| {
                let mut tags = tagged.remove(&m.id).unwrap_or_default();
                tags.sort();
                let channels = told.remove(&m.id).unwrap_or_default();
                monitor(m, tags, channels, with_secrets)
            })
            .collect(),
        status_pages: pages
            .into_iter()
            .map(|p| {
                let monitors = shown.remove(&p.id).unwrap_or_default();
                page(p, monitors, with_secrets)
            })
            .collect(),
        maintenances: maintenances::to_come(db, owner.id, now)
            .await?
            .into_iter()
            .map(|m| Maintenance {
                pages: m
                    .page_ids
                    .iter()
                    .filter_map(|id| slugs.get(id).cloned())
                    .collect(),
                title: m.title,
                description: m.description,
                timezone: m.timezone,
                starts: m.starts,
                ends: m.ends,
                repeat: m.repeat,
                notice_days: m.notice_days,
                by_tag: m.by_tag,
                tags: m.tag_names,
                monitors: m.monitor_ids,
            })
            .collect(),
        tags: tags.into_iter().map(|t| t.name).collect(),
    })
}

/// The first lines of a YAML file, for whoever opens it.
fn heading(with_secrets: bool) -> &'static str {
    if with_secrets {
        "# Devup24 설정 파일. 토큰, 비밀번호, 웹훅 주소가 그대로 들어 있습니다.\n"
    } else {
        "# Devup24 설정 파일. 비밀 값은 빼고 내보냈습니다. missing에 적힌 값은 가져온 뒤 다시 넣습니다.\n"
    }
}

pub fn yaml(file: &ConfigFile, with_secrets: bool) -> Result<String, ApiError> {
    let body = yaml_serde::to_string(file).map_err(ApiError::internal)?;
    Ok(format!("{}{body}", heading(with_secrets)))
}

pub fn json(file: &ConfigFile) -> Result<String, ApiError> {
    let body = serde_json::to_string_pretty(file).map_err(ApiError::internal)?;
    Ok(format!("{body}\n"))
}

/// "devup24-데브파이브(사내)-20261223-secrets": without what a file system refuses in a name.
pub fn file_stem(owner: &str, day: &str, with_secrets: bool) -> String {
    let name: String = owner
        .chars()
        .map(|c| match c {
            '/' | '\\' | ':' | '*' | '?' | '"' | '<' | '>' | '|' => '-',
            c if c.is_whitespace() || c.is_control() => '-',
            c => c,
        })
        .collect();
    let end = if with_secrets { "-secrets" } else { "" };
    format!("devup24-{name}-{day}{end}")
}
