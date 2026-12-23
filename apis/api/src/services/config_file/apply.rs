//! 반영하기 (FR-042): what the plan says, through the same functions as the screens, in the transaction of
//! the caller. All of it goes in, or none.

use std::collections::HashMap;

use chrono::{DateTime, Utc};
use garde::Validate;
use sea_orm::{ActiveModelTrait, ConnectionTrait, EntityTrait, IntoActiveModel, Set};
use serde::Serialize;
use vespera::Schema;
use vespera::axum::http::StatusCode;

use super::plan::{Fate, Plan, SameName, maintenance_input};
use super::{Channel, ConfigFile, Monitor, Page, refused};
use crate::auth;
use crate::error::ApiError;
use crate::models::monitor::{self as monitor_model, MonitorKind, MonitorStatus};
use crate::models::{maintenance, notification_channel, status_page, tag};
use crate::routes::api::channels::{self, Absent, ChannelInput, NaverWorksInput};
use crate::routes::api::maintenances;
use crate::routes::api::monitors::{self, MonitorInput};
use crate::routes::api::status_pages::{self, PageMonitor, StatusPageInput};
use crate::services::headers;

/// One that has something left to do.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct Named {
    pub id: i32,
    pub name: String,
}

#[derive(Debug, Default)]
pub struct Done {
    /// Monitors to look at again, once this is committed.
    pub reload: Vec<i32>,
    /// New batch jobs: whatever signals them needs the new address.
    pub heartbeats: Vec<Named>,
    /// New pages whose logo has to be uploaded again.
    pub logos: Vec<Named>,
}

/// "감시 대상 ‘예약 API’: 시간 제한은 확인 주기보다 짧아야 합니다".
fn about(what: &str, name: &str, e: ApiError) -> ApiError {
    if e.status >= StatusCode::INTERNAL_SERVER_ERROR.as_u16() {
        return e;
    }
    refused(
        "bad_item",
        format!("{what} ‘{}’: {}", name.trim(), e.message),
    )
}

/// "interval_seconds" → "intervalSeconds", as it is in the file.
fn camel(name: &str) -> String {
    let mut up = false;
    name.chars()
        .filter_map(|c| {
            if c == '_' {
                up = true;
                return None;
            }
            Some(if std::mem::take(&mut up) {
                c.to_ascii_uppercase()
            } else {
                c
            })
        })
        .collect()
}

/// What the routes look at before they are called.
fn valid<T: Validate<Context = ()>>(input: &T) -> Result<(), ApiError> {
    input.validate().map_err(|report| {
        let name = report
            .iter()
            .next()
            .map(|(path, _)| camel(&path.to_string()))
            .unwrap_or_default();
        ApiError::invalid(format!(
            "‘{name}’ 값이 너무 길거나 정해진 범위를 벗어났습니다"
        ))
    })
}

fn channel_input(c: &Channel, customer_id: i32) -> ChannelInput {
    ChannelInput {
        customer_id,
        name: c.name.clone(),
        kind: c.kind,
        webhook_url: c.webhook_url.clone(),
        request_headers: Some(
            c.request_headers
                .clone()
                .into_iter()
                .chain(
                    c.missing_headers
                        .iter()
                        .map(|h| (h.header.clone(), headers::as_dots(h))),
                )
                .collect(),
        ),
        email_to: c.email_to.clone(),
        naver_works: c.naver_works.as_ref().map(|w| NaverWorksInput {
            client_id: w.client_id.clone(),
            client_secret: w.client_secret.clone(),
            service_account: w.service_account.clone(),
            bot_id: w.bot_id.clone(),
            channel_id: w.channel_id.clone(),
            private_key: w.private_key.clone(),
        }),
        is_default: c.is_default,
    }
}

fn monitor_input(m: &Monitor, customer_id: i32, channel_ids: Vec<i32>) -> MonitorInput {
    MonitorInput {
        customer_id,
        name: m.name.clone(),
        kind: m.kind.clone(),
        target: m.target.clone(),
        port: m.port,
        interval_seconds: m.interval_seconds,
        timeout_seconds: m.timeout_seconds,
        failure_threshold: m.failure_threshold,
        recovery_threshold: m.recovery_threshold,
        renotify_minutes: m.renotify_minutes,
        http_method: m.http_method.clone(),
        accepted_status_codes: m.accepted_status_codes.clone(),
        max_redirects: m.max_redirects,
        request_headers: Some(m.request_headers.clone()),
        saved_id: None,
        request_body: m.request_body.clone(),
        ignore_tls_errors: m.ignore_tls_errors,
        cert_expiry_alert_days: m.cert_expiry_alert_days.clone(),
        keyword: m.keyword.clone(),
        keyword_rule: m.keyword_rule.clone(),
        keyword_case_sensitive: m.keyword_case_sensitive.unwrap_or_default(),
        json_path: m.json_path.clone(),
        json_expected: m.json_expected.clone(),
        json_operator: m.json_operator.clone(),
        dns_record_type: m.dns_record_type.clone(),
        dns_resolver: m.dns_resolver.clone(),
        dns_expected: m.dns_expected.clone(),
        ping_count: m.ping_count,
        description: m.description.clone(),
        tag_names: m.tags.clone(),
        channel_ids,
    }
}

/// `had`: the customer's own, whose logo and 게시 stay.
fn page_input(
    p: &Page,
    slug: &str,
    customer_id: i32,
    monitors: Vec<PageMonitor>,
    had: Option<&status_page::Model>,
) -> StatusPageInput {
    StatusPageInput {
        customer_id,
        slug: slug.to_string(),
        title: p.title.clone(),
        description: p.description.clone(),
        logo_url: had.and_then(|h| h.logo_url.clone()),
        logo_alt: match had {
            Some(h) => h.logo_alt.clone(),
            None => p.logo_alt.clone(),
        },
        language: p.language.clone(),
        timezone: p.timezone.clone(),
        footer: p.footer.clone(),
        monitors,
        // As the file says on a new page; one there was stays as it is.
        is_published: had.is_none().then_some(p.is_published),
    }
}

async fn channel<C: ConnectionTrait>(
    db: &C,
    c: &Channel,
    fate: Fate,
    customer_id: i32,
) -> Result<i32, ApiError> {
    let input = channel_input(c, customer_id);
    valid(&input)?;
    Ok(match fate.existing() {
        None => channels::add(db, &input, Absent::LeftEmpty).await?.id,
        Some(id) => {
            let row = notification_channel::Entity::find_by_id(id)
                .one(db)
                .await?
                .ok_or_else(|| ApiError::not_found("알림 채널"))?;
            channels::change(db, row, &input, Absent::LeftEmpty)
                .await?
                .id
        }
    })
}

async fn monitor<C: ConnectionTrait>(
    db: &C,
    m: &Monitor,
    fate: Fate,
    customer_id: i32,
    channel_ids: Vec<i32>,
) -> Result<i32, ApiError> {
    let input = monitor_input(m, customer_id, channel_ids);
    valid(&input)?;
    let sealed = |saved| headers::from_file(&m.request_headers, &m.missing, saved);
    let Some(id) = fate.existing() else {
        let row = monitors::add(db, &input, sealed(None)).await?;
        let id = row.id;
        if m.paused {
            let mut am = row.into_active_model();
            am.status = Set(MonitorStatus::Paused);
            am.update(db).await?;
        }
        return Ok(id);
    };
    let row = monitor_model::Entity::find_by_id(id)
        .one(db)
        .await?
        .ok_or_else(|| ApiError::not_found("감시 대상"))?;
    let headers = sealed(row.request_headers.as_ref());
    monitors::change(db, row, &input, headers).await?;
    Ok(id)
}

async fn page<C: ConnectionTrait>(
    db: &C,
    p: &Page,
    (fate, slug): &(Fate, String),
    customer_id: i32,
    monitors: Vec<PageMonitor>,
) -> Result<i32, ApiError> {
    let had = match fate.existing() {
        Some(id) => status_page::Entity::find_by_id(id).one(db).await?,
        None => None,
    };
    let input = page_input(p, slug, customer_id, monitors, had.as_ref());
    valid(&input)?;
    // 비공개 as the file says on a new page, and as it is on one there was.
    let private = had
        .as_ref()
        .map_or(p.is_private, |h| h.is_private == Some(true));
    let hash = p.password_hash.as_ref().filter(|_| private);
    if hash.is_some_and(|hash| !auth::usable_hash(hash)) {
        return Err(ApiError::invalid("‘passwordHash’ 값이 맞지 않습니다"));
    }
    let id = match had {
        Some(had) => {
            let id = had.id;
            status_pages::change(db, had, &input).await?;
            id
        }
        None => status_pages::add(db, &input).await?.id,
    };
    let mut am = status_page::ActiveModel {
        id: Set(id),
        powered_by_hidden: Set(Some(!p.powered_by)),
        ..Default::default()
    };
    if *fate == Fate::New {
        am.is_private = Set(Some(private));
    }
    if let Some(hash) = hash {
        am.password_hash = Set(Some(hash.clone()));
    }
    am.update(db).await?;
    Ok(id)
}

/// Those that this mode leaves alone.
fn untouched(fate: Fate, how: SameName) -> Option<i32> {
    match fate {
        Fate::Differs(_) if how == SameName::Overwrite => None,
        fate => fate.existing(),
    }
}

pub async fn apply<C: ConnectionTrait>(
    db: &C,
    file: &ConfigFile,
    plan: &Plan,
    customer_id: i32,
    how: SameName,
    now: DateTime<Utc>,
) -> Result<Done, ApiError> {
    let mut done = Done::default();
    for (name, _) in plan.tags.iter().filter(|(_, new)| *new) {
        if name.chars().count() > 50 {
            return Err(about(
                "태그",
                name,
                ApiError::invalid("50자 이내로 넣습니다"),
            ));
        }
        tag::ActiveModel {
            customer_id: Set(customer_id),
            name: Set(name.clone()),
            created_at: Set(now.fixed_offset()),
            ..Default::default()
        }
        .insert(db)
        .await?;
    }
    // From the ids of the file to those of the customer.
    let mut channel_ids: HashMap<i32, i32> = HashMap::new();
    for (c, fate) in file.channels.iter().zip(&plan.channels) {
        let id = match untouched(*fate, how) {
            Some(id) => id,
            None => channel(db, c, *fate, customer_id)
                .await
                .map_err(|e| about("알림 채널", &c.name, e))?,
        };
        channel_ids.insert(c.id, id);
    }
    let mut monitor_ids: HashMap<i32, i32> = HashMap::new();
    for (m, fate) in file.monitors.iter().zip(&plan.monitors) {
        let id = match untouched(*fate, how) {
            Some(id) => id,
            None => {
                let told = m.channels.iter().map(|c| channel_ids[c]).collect();
                let id = monitor(db, m, *fate, customer_id, told)
                    .await
                    .map_err(|e| about("감시 대상", &m.name, e))?;
                done.reload.push(id);
                if *fate == Fate::New && m.kind == MonitorKind::Heartbeat {
                    done.heartbeats.push(Named {
                        id,
                        name: m.name.trim().to_string(),
                    });
                }
                id
            }
        };
        monitor_ids.insert(m.id, id);
    }
    let mut page_ids: HashMap<&str, i32> = HashMap::new();
    for (p, planned) in file.status_pages.iter().zip(&plan.pages) {
        let id = match untouched(planned.0, how) {
            Some(id) => id,
            None => {
                let shown = p
                    .monitors
                    .iter()
                    .map(|s| PageMonitor {
                        monitor_id: monitor_ids[&s.monitor],
                        display_name: s.display_name.clone(),
                        group_name: s.group_name.clone(),
                    })
                    .collect();
                let id = page(db, p, planned, customer_id, shown)
                    .await
                    .map_err(|e| about("상태 페이지", &p.title, e))?;
                if planned.0 == Fate::New && p.has_logo {
                    done.logos.push(Named {
                        id,
                        name: p.title.trim().to_string(),
                    });
                }
                id
            }
        };
        page_ids.insert(&p.slug, id);
    }
    for (m, fate) in file.maintenances.iter().zip(&plan.maintenances) {
        if matches!(fate, Fate::Out(_)) || untouched(*fate, how).is_some() {
            continue;
        }
        let on = m.monitors.iter().map(|id| monitor_ids[id]).collect();
        let pages = m.pages.iter().map(|p| page_ids[p.as_str()]).collect();
        let input = maintenance_input(m, customer_id, on, pages);
        let put = async {
            valid(&input)?;
            match fate.existing() {
                None => maintenances::add(db, &input, now).await,
                Some(id) => {
                    let row = maintenance::Entity::find_by_id(id)
                        .one(db)
                        .await?
                        .ok_or_else(|| ApiError::not_found("점검 일정"))?;
                    maintenances::change(db, &row, &input, None, now).await
                }
            }
        };
        put.await.map_err(|e| about("점검 일정", &m.title, e))?;
    }
    Ok(done)
}
