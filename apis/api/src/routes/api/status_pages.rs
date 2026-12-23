//! Status page management (SCR-08): pages, shown monitors and incident notices.

use std::collections::HashMap;

use chrono::{DateTime, Utc};
use garde::Validate;
use sea_orm::{
    ActiveModelTrait, ColumnTrait, ConnectionTrait, EntityTrait, IntoActiveModel, PaginatorTrait,
    QueryFilter, QueryOrder, Set, TransactionTrait,
};
use serde::{Deserialize, Serialize};
use vespera::Schema;
use vespera::Validated;
use vespera::axum::Json;
use vespera::axum::extract::{Path, Query, State};
use vespera::axum::http::{HeaderMap, StatusCode};

use crate::auth;
use crate::error::{ApiError, ApiResult};
use crate::models::status_notice::{self, NoticeState};
use crate::models::status_notice_update::{self, NoticeUpdateState};
use crate::models::{
    customer, incident, monitor, status_notice_monitor, status_page, status_page_monitor,
    uploaded_file,
};
use crate::routes::api::monitors::Deleted;
use crate::routes::api::public::{
    DayBar, PastMaintenance, PublicMaintenance, PublicNotice, PublicQuery, PublicState, day_offset,
    histories, overall, page_maintenances, page_notices, public_state,
};
use crate::routes::api::uploads;
use crate::services::domain_state::{Answer, DomainState, Reason};
use crate::services::page_domain::{self, Wanted};
use crate::services::page_door::{self, MIN_PASSWORD_CHARS};
use crate::services::settings;
use crate::utils::AppState;

#[derive(Debug, Clone, Deserialize, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct PageMonitor {
    pub monitor_id: i32,
    pub display_name: Option<String>,
    pub group_name: Option<String>,
}

/// The logo file as the edit screen shows it (08-2: "devfive-logo.svg 18KB").
#[derive(Debug, Clone, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct LogoFile {
    pub name: String,
    pub size: i64,
}

#[derive(Debug, Deserialize, Schema, Validate)]
#[serde(rename_all = "camelCase")]
pub struct StatusPageInput {
    #[garde(range(min = 1))]
    pub customer_id: i32,
    /// Lowercase letters, digits and hyphens, 3~40 (SCR-08-1); served at /status/{slug}.
    #[garde(length(chars, min = 1, max = 64))]
    pub slug: String,
    #[garde(length(chars, min = 1, max = 100))]
    pub title: String,
    #[garde(length(chars, max = 2000))]
    pub description: Option<String>,
    #[garde(length(max = 2048))]
    pub logo_url: Option<String>,
    /// 로고 대체 글: required once there is a logo (SCR-08-2).
    #[garde(length(chars, max = 200))]
    pub logo_alt: Option<String>,
    /// 표시 언어: ko (default) or en.
    #[garde(length(max = 8))]
    pub language: Option<String>,
    /// 시간대 of the public page, e.g. Asia/Seoul; none follows the install.
    #[garde(length(max = 64))]
    pub timezone: Option<String>,
    /// 아래쪽 글 (선택).
    #[garde(length(chars, max = 500))]
    pub footer: Option<String>,
    /// Shown monitors in display order.
    #[serde(default)]
    #[garde(length(max = 200))]
    pub monitors: Vec<PageMonitor>,
    /// 게시. Left out, a new page is published and one there is stays as it is (FR-030).
    #[garde(skip)]
    pub is_published: Option<bool>,
}

fn trimmed(s: &Option<String>) -> Option<String> {
    s.as_deref()
        .map(str::trim)
        .filter(|t| !t.is_empty())
        .map(str::to_string)
}

pub fn valid_slug(s: &str) -> bool {
    (3..=40).contains(&s.len())
        && s.chars()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-')
        && !s.starts_with('-')
        && !s.ends_with('-')
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct StatusPageItem {
    pub id: i32,
    pub customer_id: i32,
    pub slug: String,
    pub title: String,
    pub is_published: bool,
    /// 비공개: only with the password (FR-036).
    pub is_private: bool,
    /// 비공개 without one, as a 설정 파일 left it: no visitor sees it until there is one.
    pub needs_password: bool,
    /// 자체 도메인: connected, its address is the one shown and opened (08-7).
    pub domain: Option<String>,
    pub domain_state: Option<DomainState>,
    pub monitor_count: i64,
    pub active_notice_count: i64,
    pub path: String,
    /// 지금 상태: the public page's top line (정상 · 일부 장애 · 점검 중).
    pub overall: PublicState,
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct StatusPageDetail {
    pub id: i32,
    pub customer_id: i32,
    pub slug: String,
    pub title: String,
    pub description: Option<String>,
    pub logo_url: Option<String>,
    pub logo_alt: Option<String>,
    /// The uploaded logo's name and size; none for no logo or an outside address.
    pub logo: Option<LogoFile>,
    pub language: String,
    pub timezone: Option<String>,
    pub footer: Option<String>,
    pub is_published: bool,
    pub monitors: Vec<PageMonitor>,
    pub path: String,
    /// The 자체 도메인 it opens at, once connected.
    pub connected_domain: Option<String>,
}

#[derive(Debug, Deserialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct PageQuery {
    pub customer_id: Option<i32>,
}

#[vespera::route(get, tags = ["status-pages"])]
pub async fn list(
    State(state): State<AppState>,
    Query(q): Query<PageQuery>,
) -> ApiResult<Vec<StatusPageItem>> {
    let mut query = status_page::Entity::find();
    if let Some(c) = q.customer_id {
        query = query.filter(status_page::Column::CustomerId.eq(c));
    }
    let mut out = Vec::new();
    for p in query
        .order_by_asc(status_page::Column::Title)
        .all(&state.db)
        .await?
    {
        let shown: Vec<i32> = status_page_monitor::Entity::find()
            .filter(status_page_monitor::Column::StatusPageId.eq(p.id))
            .all(&state.db)
            .await?
            .into_iter()
            .map(|l| l.monitor_id)
            .collect();
        let monitor_count = i64::try_from(shown.len()).unwrap_or(i64::MAX);
        let states: Vec<PublicState> = if shown.is_empty() {
            vec![]
        } else {
            monitor::Entity::find()
                .filter(monitor::Column::Id.is_in(shown))
                .all(&state.db)
                .await?
                .iter()
                .map(public_state)
                .collect()
        };
        let active_notice_count = active_notices(&state.db, p.id).await?;
        let domain = page_domain::of_page(&state.db, p.id).await?;
        out.push(StatusPageItem {
            needs_password: page_door::no_password(&p),
            domain_state: domain
                .as_ref()
                .map(|d| page_domain::connection_of(d).state(Utc::now())),
            domain: domain.map(|d| d.domain),
            path: format!("/status/{}", p.slug),
            id: p.id,
            customer_id: p.customer_id,
            slug: p.slug,
            title: p.title,
            is_published: p.is_published,
            is_private: p.is_private == Some(true),
            monitor_count,
            active_notice_count,
            overall: overall(&states),
        });
    }
    Ok(Json(out))
}

async fn active_notices<C: ConnectionTrait>(db: &C, page_id: i32) -> Result<i64, ApiError> {
    let going_on = status_notice::Entity::find()
        .filter(status_notice::Column::StatusPageId.eq(page_id))
        .filter(status_notice::Column::ResolvedAt.is_null());
    Ok(i64::try_from(going_on.count(db).await?).unwrap_or(i64::MAX))
}

async fn detail<C: ConnectionTrait>(db: &C, id: i32) -> Result<StatusPageDetail, ApiError> {
    let p = status_page::Entity::find_by_id(id)
        .one(db)
        .await?
        .ok_or_else(|| ApiError::not_found("상태 페이지"))?;
    let monitors = status_page_monitor::Entity::find()
        .filter(status_page_monitor::Column::StatusPageId.eq(id))
        .order_by_asc(status_page_monitor::Column::SortOrder)
        .all(db)
        .await?
        .into_iter()
        .map(|m| PageMonitor {
            monitor_id: m.monitor_id,
            display_name: m.display_name,
            group_name: m.group_name,
        })
        .collect();
    let logo = match p.logo_url.as_deref().and_then(uploads::file_id) {
        Some(file) => uploaded_file::Entity::find_by_id(file)
            .one(db)
            .await?
            .map(|f| LogoFile {
                name: f.name,
                size: i64::from(f.size),
            }),
        None => None,
    };
    let connected_domain = page_domain::of_page(db, id)
        .await?
        .filter(|d| d.connected)
        .map(|d| d.domain);
    Ok(StatusPageDetail {
        connected_domain,
        path: format!("/status/{}", p.slug),
        id: p.id,
        customer_id: p.customer_id,
        slug: p.slug,
        title: p.title,
        description: p.description,
        logo_url: p.logo_url,
        logo_alt: p.logo_alt,
        logo,
        language: p.language.unwrap_or_else(|| "ko".to_string()),
        timezone: p.timezone,
        footer: p.footer,
        is_published: p.is_published,
        monitors,
    })
}

async fn check_input<C: ConnectionTrait>(
    db: &C,
    input: &StatusPageInput,
    own_id: Option<i32>,
) -> Result<(), ApiError> {
    if !valid_slug(&input.slug) {
        return Err(ApiError::invalid(
            "주소 이름은 영문 소문자·숫자·하이픈 3~40자로 씁니다",
        ));
    }
    let has_logo = input.logo_url.as_deref().is_some_and(|u| !u.is_empty());
    if has_logo
        && input
            .logo_alt
            .as_deref()
            .is_none_or(|a| a.trim().is_empty())
    {
        return Err(ApiError::invalid(
            "로고를 올리면 로고 대체 글을 꼭 넣어야 합니다",
        ));
    }
    if input
        .language
        .as_deref()
        .is_some_and(|l| l != "ko" && l != "en")
    {
        return Err(ApiError::invalid("표시 언어는 한국어나 영어로 고릅니다"));
    }
    customer::Entity::find_by_id(input.customer_id)
        .one(db)
        .await?
        .ok_or_else(|| ApiError::not_found("고객"))?;
    if let Some(existing) = status_page::Entity::find()
        .filter(status_page::Column::Slug.eq(input.slug.clone()))
        .one(db)
        .await?
        && Some(existing.id) != own_id
    {
        return Err(ApiError::conflict(
            "duplicate_slug",
            "이미 쓰고 있는 주소 이름입니다",
        ));
    }
    if let Some(url) = &input.logo_url
        && !url.is_empty()
        && !url.starts_with("https://")
        && !url.starts_with('/')
    {
        return Err(ApiError::invalid(
            "로고 주소는 https:// 또는 /로 시작합니다",
        ));
    }
    let ids: Vec<i32> = input.monitors.iter().map(|m| m.monitor_id).collect();
    if !ids.is_empty() {
        let valid: HashMap<i32, i32> = monitor::Entity::find()
            .filter(monitor::Column::Id.is_in(ids.clone()))
            .all(db)
            .await?
            .into_iter()
            .map(|m| (m.id, m.customer_id))
            .collect();
        if ids
            .iter()
            .any(|id| valid.get(id) != Some(&input.customer_id))
        {
            return Err(ApiError::invalid(
                "이 고객의 감시 대상만 보여 줄 수 있습니다",
            ));
        }
    }
    Ok(())
}

async fn replace_monitors<C: ConnectionTrait>(
    db: &C,
    page_id: i32,
    monitors: &[PageMonitor],
) -> Result<(), ApiError> {
    status_page_monitor::Entity::delete_many()
        .filter(status_page_monitor::Column::StatusPageId.eq(page_id))
        .exec(db)
        .await?;
    let mut seen = std::collections::HashSet::new();
    for (i, m) in monitors.iter().enumerate() {
        if !seen.insert(m.monitor_id) {
            continue;
        }
        status_page_monitor::ActiveModel {
            status_page_id: Set(page_id),
            monitor_id: Set(m.monitor_id),
            display_name: Set(m.display_name.clone().filter(|s| !s.trim().is_empty())),
            group_name: Set(m.group_name.clone().filter(|s| !s.trim().is_empty())),
            sort_order: Set(i as i32),
        }
        .insert(db)
        .await?;
    }
    Ok(())
}

/// Puts a new page in.
pub async fn add<C: ConnectionTrait>(
    db: &C,
    input: &StatusPageInput,
) -> Result<status_page::Model, ApiError> {
    check_input(db, input, None).await?;
    let p = status_page::ActiveModel {
        customer_id: Set(input.customer_id),
        slug: Set(input.slug.clone()),
        title: Set(input.title.trim().to_string()),
        description: Set(input.description.clone().filter(|d| !d.trim().is_empty())),
        logo_url: Set(input.logo_url.clone().filter(|d| !d.is_empty())),
        logo_alt: Set(trimmed(&input.logo_alt)),
        language: Set(input.language.clone()),
        timezone: Set(trimmed(&input.timezone)),
        footer: Set(trimmed(&input.footer)),
        is_published: Set(input.is_published.unwrap_or(true)),
        created_at: Set(Utc::now().fixed_offset()),
        ..Default::default()
    }
    .insert(db)
    .await?;
    replace_monitors(db, p.id, &input.monitors).await?;
    Ok(p)
}

/// Puts what is typed in place of what the page had. Its 공개 설정 stays, and unless the input says
/// so whether it is published.
pub async fn change<C: ConnectionTrait>(
    db: &C,
    p: status_page::Model,
    input: &StatusPageInput,
) -> Result<(), ApiError> {
    let id = p.id;
    if p.customer_id != input.customer_id {
        return Err(ApiError::invalid("상태 페이지의 고객은 바꿀 수 없습니다"));
    }
    check_input(db, input, Some(id)).await?;
    let mut am = p.into_active_model();
    am.slug = Set(input.slug.clone());
    am.title = Set(input.title.trim().to_string());
    am.description = Set(input.description.clone().filter(|d| !d.trim().is_empty()));
    am.logo_url = Set(input.logo_url.clone().filter(|d| !d.is_empty()));
    am.logo_alt = Set(trimmed(&input.logo_alt));
    am.language = Set(input.language.clone());
    am.timezone = Set(trimmed(&input.timezone));
    am.footer = Set(trimmed(&input.footer));
    if let Some(published) = input.is_published {
        am.is_published = Set(published);
    }
    am.updated_at = Set(Some(Utc::now().fixed_offset()));
    am.update(db).await?;
    replace_monitors(db, id, &input.monitors).await
}

#[vespera::route(post, tags = ["status-pages"], error_status = [404, 409, 422])]
pub async fn create(
    State(state): State<AppState>,
    Validated(Json(input)): Validated<Json<StatusPageInput>>,
) -> ApiResult<StatusPageDetail> {
    let txn = state.db.begin().await?;
    let p = add(&txn, &input).await?;
    let d = detail(&txn, p.id).await?;
    txn.commit().await?;
    Ok(Json(d))
}

#[vespera::route(get, path = "/{id}", tags = ["status-pages"], error_status = [404])]
pub async fn get_one(
    State(state): State<AppState>,
    Path(id): Path<i32>,
) -> ApiResult<StatusPageDetail> {
    Ok(Json(detail(&state.db, id).await?))
}

/// A monitor of the page's customer as the 08-2 preview draws it, before it is saved.
#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct PreviewService {
    pub monitor_id: i32,
    /// The monitor's own name (the 표시 이름 is the editor's).
    pub name: String,
    pub state: PublicState,
    pub uptime90d: Option<f64>,
    /// Oldest first, 90 entries.
    pub days: Vec<DayBar>,
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct PagePreview {
    pub offset_minutes: i32,
    pub updated_at: DateTime<Utc>,
    /// Every monitor of the page's customer, so one added in the editor shows at once.
    pub services: Vec<PreviewService>,
    pub active_notices: Vec<PublicNotice>,
    pub past_notices: Vec<PublicNotice>,
    /// 아래쪽 표시 of 공개 설정.
    pub powered_by: bool,
    /// Their targets are monitor ids, as text: the names and the order are the editor's.
    pub maintenances: Vec<PublicMaintenance>,
    pub past_maintenances: Vec<PastMaintenance>,
}

/// 미리보기 (저장 전) of 08-2 (명세 11:20658): the data the public page would draw for any
/// arrangement of the customer's monitors; the editor puts its unsaved names and order on it.
#[vespera::route(get, path = "/{id}/preview", tags = ["status-pages"], error_status = [404])]
pub async fn preview(
    State(state): State<AppState>,
    Path(id): Path<i32>,
    Query(q): Query<PublicQuery>,
) -> ApiResult<PagePreview> {
    let page = status_page::Entity::find_by_id(id)
        .one(&state.db)
        .await?
        .ok_or_else(|| ApiError::not_found("상태 페이지"))?;
    let monitors = monitor::Entity::find()
        .filter(monitor::Column::CustomerId.eq(page.customer_id))
        .order_by_asc(monitor::Column::Name)
        .all(&state.db)
        .await?;
    let now = Utc::now();
    let (offset_minutes, offset) = day_offset(q.offset_minutes)?;
    let mut history = histories(
        &state.db,
        &state.day_counts,
        &monitors,
        offset_minutes,
        offset,
        now,
    )
    .await?;
    let links = status_page_monitor::Entity::find()
        .filter(status_page_monitor::Column::StatusPageId.eq(id))
        .all(&state.db)
        .await?;
    let names: HashMap<i32, &str> = monitors.iter().map(|m| (m.id, m.name.as_str())).collect();
    let shown: HashMap<i32, String> = links
        .into_iter()
        .filter_map(|l| {
            let own = names.get(&l.monitor_id)?;
            Some((
                l.monitor_id,
                l.display_name.unwrap_or_else(|| (*own).to_string()),
            ))
        })
        .collect();
    let (active_notices, past_notices) = page_notices(&state.db, id, &shown, now).await?;
    let ids: Vec<(i32, String)> = monitors.iter().map(|m| (m.id, m.id.to_string())).collect();
    let (maintenances, past_maintenances) = page_maintenances(&state.db, id, &ids, now).await?;
    let services = monitors
        .iter()
        .filter_map(|m| {
            let h = history.remove(&m.id)?;
            Some(PreviewService {
                monitor_id: m.id,
                name: m.name.clone(),
                state: h.state,
                uptime90d: h.uptime90d,
                days: h.days,
            })
        })
        .collect();
    Ok(Json(PagePreview {
        powered_by: page.powered_by_hidden != Some(true),
        offset_minutes,
        updated_at: now,
        services,
        active_notices,
        past_notices,
        maintenances,
        past_maintenances,
    }))
}

#[vespera::route(put, path = "/{id}", tags = ["status-pages"], error_status = [404, 409, 422])]
pub async fn update(
    State(state): State<AppState>,
    Path(id): Path<i32>,
    Validated(Json(input)): Validated<Json<StatusPageInput>>,
) -> ApiResult<StatusPageDetail> {
    let txn = state.db.begin().await?;
    let p = status_page::Entity::find_by_id(id)
        .one(&txn)
        .await?
        .ok_or_else(|| ApiError::not_found("상태 페이지"))?;
    change(&txn, p, &input).await?;
    let d = detail(&txn, id).await?;
    txn.commit().await?;
    Ok(Json(d))
}

/// 지금 값: where the DNS leads the domain now.
#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct FoundRecords {
    pub cname: Option<String>,
    pub ips: Vec<String>,
}

/// 자체 도메인 as 공개 설정 shows it (08-6 ~ 08-6-8).
#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct PageDomain {
    pub domain: String,
    pub state: DomainState,
    /// None: connected, or nobody looked yet.
    pub reason: Option<Reason>,
    /// When it was first found not to open any more.
    pub lost_at: Option<DateTime<Utc>>,
    pub checked_at: Option<DateTime<Utc>>,
    /// Still looked at by itself.
    pub goes_on: bool,
    /// None: the DNS could not be asked.
    pub records: Option<FoundRecords>,
}

/// 공개 설정 (SCR-08-6). The password itself is never told, only that there is one.
#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct PageVisibility {
    /// 게시 (SCR-08-8): off, its address is none to everybody, the admin as well.
    pub is_published: bool,
    /// 장애 공지 going on, which nobody sees any more once it is not published (08-8-3-2).
    pub active_notice_count: i64,
    pub is_private: bool,
    pub has_password: bool,
    /// 'Powered by Devup24' 보이기.
    pub powered_by: bool,
    pub domain: Option<PageDomain>,
    /// What the customer puts into the DNS. None: there is no 외부 접속 주소, and a domain can only be
    /// taken away (08-6-6-2).
    pub wanted: Option<Wanted>,
}

#[derive(Debug, Deserialize, Schema, Validate)]
#[serde(rename_all = "camelCase")]
pub struct PageVisibilityInput {
    #[garde(skip)]
    pub is_published: bool,
    /// 자체 도메인; none or empty takes it away.
    #[garde(length(chars, max = 300))]
    pub domain: Option<String>,
    #[garde(skip)]
    pub is_private: bool,
    /// A new password; none or empty keeps the one there is. Read only with isPrivate.
    #[garde(length(chars, max = 128))]
    pub password: Option<String>,
    #[garde(skip)]
    pub powered_by: bool,
}

async fn visibility_of<C: ConnectionTrait>(
    db: &C,
    p: &status_page::Model,
) -> Result<PageVisibility, ApiError> {
    let now = Utc::now();
    let domain = page_domain::of_page(db, p.id).await?.map(|row| {
        let c = page_domain::connection_of(&row);
        PageDomain {
            state: c.state(now),
            reason: c.reason,
            lost_at: c.lost_at,
            checked_at: c.checked_at,
            goes_on: c.goes_on(now),
            records: page_domain::records_at(&row).map(|r| FoundRecords {
                cname: r.cname,
                ips: r.ips.iter().map(ToString::to_string).collect(),
            }),
            domain: row.domain,
        }
    });
    Ok(PageVisibility {
        is_published: p.is_published,
        active_notice_count: active_notices(db, p.id).await?,
        is_private: p.is_private == Some(true),
        has_password: p.password_hash.is_some(),
        powered_by: p.powered_by_hidden != Some(true),
        domain,
        wanted: settings::external_url(db)
            .await?
            .as_deref()
            .and_then(page_domain::wanted),
    })
}

/// Gives the page the typed domain, or takes its own away. The admin screens must stay open: a
/// domain they are opened at is refused (유진 12/22).
async fn save_domain<C: ConnectionTrait>(
    db: &C,
    page_id: i32,
    typed: Option<&str>,
    headers: &HeaderMap,
) -> Result<(), ApiError> {
    let refused = |code: &str, message: String| {
        Err(ApiError::new(
            StatusCode::UNPROCESSABLE_ENTITY,
            code,
            message,
        ))
    };
    let Some(typed) = typed.map(str::trim).filter(|d| !d.is_empty()) else {
        return Ok(page_domain::take_away(db, page_id).await?);
    };
    let Some(domain) = page_domain::domain_of(typed) else {
        return refused(
            "domain_shape",
            "도메인만 넣어 주세요. 예: status.devfive.kr".to_string(),
        );
    };
    // The one it has stays, whatever became of the 외부 접속 주소 since.
    let own = page_domain::of_page(db, page_id).await?;
    if own.is_some_and(|row| row.domain == domain) {
        return Ok(());
    }
    let Some(external) = settings::external_url(db).await? else {
        return refused(
            "external_url_needed",
            "외부 접속 주소를 먼저 넣어 주세요".to_string(),
        );
    };
    let of_admin = page_domain::external_domain(&external).is_some_and(|d| d == domain)
        || page_domain::names_asked(headers)
            .iter()
            .any(|name| page_domain::is_name(name, &domain));
    if of_admin {
        return refused(
            "domain_of_admin",
            "관리 화면이 쓰는 도메인입니다. 다른 도메인을 넣어 주세요.".to_string(),
        );
    }
    if let Some(other) = page_domain::owner(db, &domain).await? {
        let title = status_page::Entity::find_by_id(other.status_page_id)
            .one(db)
            .await?
            .map_or_else(String::new, |p| p.title);
        return refused(
            "domain_taken",
            format!("‘{title}’ 상태 페이지가 이미 쓰는 도메인입니다."),
        );
    }
    Ok(page_domain::give(db, page_id, &domain, Utc::now()).await?)
}

#[vespera::route(get, path = "/{id}/visibility", tags = ["status-pages"], error_status = [404])]
pub async fn visibility(
    State(state): State<AppState>,
    Path(id): Path<i32>,
) -> ApiResult<PageVisibility> {
    let p = status_page::Entity::find_by_id(id)
        .one(&state.db)
        .await?
        .ok_or_else(|| ApiError::not_found("상태 페이지"))?;
    Ok(Json(visibility_of(&state.db, &p).await?))
}

#[vespera::route(put, path = "/{id}/visibility", tags = ["status-pages"], error_status = [404, 422])]
pub async fn set_visibility(
    State(state): State<AppState>,
    Path(id): Path<i32>,
    headers: HeaderMap,
    Validated(Json(input)): Validated<Json<PageVisibilityInput>>,
) -> ApiResult<PageVisibility> {
    let txn = state.db.begin().await?;
    let p = status_page::Entity::find_by_id(id)
        .one(&txn)
        .await?
        .ok_or_else(|| ApiError::not_found("상태 페이지"))?;
    let password = input
        .password
        .as_deref()
        .filter(|p| input.is_private && !p.is_empty());
    if password.is_none() && input.is_private && p.password_hash.is_none() {
        return Err(ApiError::invalid("비밀번호를 넣어 주세요"));
    }
    if password.is_some_and(|p| p.chars().count() < MIN_PASSWORD_CHARS) {
        return Err(ApiError::invalid(format!(
            "{MIN_PASSWORD_CHARS}자 이상 넣어 주세요"
        )));
    }
    save_domain(&txn, id, input.domain.as_deref(), &headers).await?;
    let mut am = p.into_active_model();
    if let Some(password) = password {
        am.password_hash = Set(Some(auth::hash_password(password)?));
    } else if !input.is_private {
        am.password_hash = Set(None);
    }
    am.is_published = Set(input.is_published);
    am.is_private = Set(Some(input.is_private));
    am.powered_by_hidden = Set(Some(!input.powered_by));
    am.updated_at = Set(Some(Utc::now().fixed_offset()));
    let saved = visibility_of(&txn, &am.update(&txn).await?).await?;
    txn.commit().await?;
    Ok(Json(saved))
}

#[derive(Debug, Deserialize, Schema, Validate)]
#[serde(rename_all = "camelCase")]
pub struct DomainCheckInput {
    /// What the admin's browser was answered at https://{domain}/api/public/domain-check. None: it
    /// did not get there.
    #[garde(length(max = 2000))]
    pub proof: Option<String>,
}

/// [지금 다시 확인], and the first look after saving: this server's look, and what the admin's
/// browser found. Either one getting here is 연결됨 (유진 12/22).
#[vespera::route(post, path = "/{id}/domain/check", tags = ["status-pages"], error_status = [404, 422])]
pub async fn check_domain(
    State(state): State<AppState>,
    Path(id): Path<i32>,
    Validated(Json(input)): Validated<Json<DomainCheckInput>>,
) -> ApiResult<PageVisibility> {
    let row = page_domain::of_page(&state.db, id)
        .await?
        .ok_or_else(|| ApiError::not_found("자체 도메인"))?;
    let outside = input
        .proof
        .as_deref()
        .map(|proof| page_domain::read_proof(proof, &row.domain, Utc::now()));
    let external = settings::external_url(&state.db).await?;
    let mut look = page_domain::look(&row.domain, external.as_deref()).await;
    // This server cannot get out, but the browser was told that the proxy changes the name.
    if look.answer == Answer::NoConnection && outside == Some(Answer::OwnByAnotherName) {
        look.answer = Answer::OwnByAnotherName;
    }
    page_domain::keep(
        &state.db,
        id,
        &row.domain,
        &look,
        outside == Some(Answer::Own),
        true,
        Utc::now(),
    )
    .await?;
    let p = status_page::Entity::find_by_id(id)
        .one(&state.db)
        .await?
        .ok_or_else(|| ApiError::not_found("상태 페이지"))?;
    Ok(Json(visibility_of(&state.db, &p).await?))
}

#[vespera::route(delete, path = "/{id}", tags = ["status-pages"], error_status = [404])]
pub async fn delete(State(state): State<AppState>, Path(id): Path<i32>) -> ApiResult<Deleted> {
    let res = status_page::Entity::delete_by_id(id)
        .exec(&state.db)
        .await?;
    if res.rows_affected == 0 {
        return Err(ApiError::not_found("상태 페이지"));
    }
    Ok(Json(Deleted { id }))
}

#[derive(Debug, Clone, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct NoticeUpdateItem {
    pub id: i32,
    pub state: NoticeUpdateState,
    pub body: String,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct NoticeItem {
    pub id: i32,
    pub status_page_id: i32,
    pub title: String,
    pub state: NoticeState,
    pub created_at: DateTime<Utc>,
    pub resolved_at: Option<DateTime<Utc>>,
    /// The outage it was posted for, if any (06-2 공지 올리기).
    pub incident_id: Option<i32>,
    /// 영향받는 서비스 (08-4): monitor ids.
    pub affected: Vec<i32>,
    /// Newest first.
    pub updates: Vec<NoticeUpdateItem>,
}

pub async fn notices_for<C: ConnectionTrait>(
    db: &C,
    page_id: i32,
    since: Option<DateTime<Utc>>,
) -> Result<Vec<NoticeItem>, ApiError> {
    let mut q =
        status_notice::Entity::find().filter(status_notice::Column::StatusPageId.eq(page_id));
    if let Some(s) = since {
        q = q.filter(status_notice::Column::CreatedAt.gte(s.fixed_offset()));
    }
    let notices = q
        .order_by_desc(status_notice::Column::CreatedAt)
        .all(db)
        .await?;
    let mut out = Vec::with_capacity(notices.len());
    for n in notices {
        let updates = status_notice_update::Entity::find()
            .filter(status_notice_update::Column::StatusNoticeId.eq(n.id))
            .order_by_desc(status_notice_update::Column::CreatedAt)
            .order_by_desc(status_notice_update::Column::Id)
            .all(db)
            .await?
            .into_iter()
            .map(|u| NoticeUpdateItem {
                id: u.id,
                state: u.state,
                body: u.body,
                created_at: u.created_at.with_timezone(&Utc),
            })
            .collect();
        out.push(NoticeItem {
            id: n.id,
            status_page_id: n.status_page_id,
            title: n.title,
            state: n.state,
            created_at: n.created_at.with_timezone(&Utc),
            resolved_at: n.resolved_at.map(|t| t.with_timezone(&Utc)),
            incident_id: n.incident_id,
            affected: status_notice_monitor::Entity::find()
                .filter(status_notice_monitor::Column::StatusNoticeId.eq(n.id))
                .all(db)
                .await?
                .into_iter()
                .map(|a| a.monitor_id)
                .collect(),
            updates,
        });
    }
    Ok(out)
}

#[vespera::route(get, path = "/{id}/notices", tags = ["status-pages"], error_status = [404])]
pub async fn notices(
    State(state): State<AppState>,
    Path(id): Path<i32>,
) -> ApiResult<Vec<NoticeItem>> {
    status_page::Entity::find_by_id(id)
        .one(&state.db)
        .await?
        .ok_or_else(|| ApiError::not_found("상태 페이지"))?;
    Ok(Json(notices_for(&state.db, id, None).await?))
}

#[derive(Debug, Deserialize, Schema, Validate)]
#[serde(rename_all = "camelCase")]
pub struct NoticeInput {
    #[garde(length(chars, min = 1, max = 200))]
    pub title: String,
    #[garde(skip)]
    pub state: NoticeState,
    /// 내용, up to 2,000 characters (08-4 11:20143).
    #[garde(length(chars, min = 1, max = 2000))]
    pub body: String,
    /// The outage it is posted for (04 상태 페이지에 공지 올리기, 06-2 공지 올리기).
    #[garde(skip)]
    pub incident_id: Option<i32>,
    /// 영향받는 서비스: monitor ids. Empty with an outage: the outage's service.
    #[serde(default)]
    #[garde(length(max = 200))]
    pub affected: Vec<i32>,
}

/// Sets a notice's 영향받는 서비스 to `ids` (each once).
pub async fn set_affected<C: ConnectionTrait>(
    db: &C,
    notice_id: i32,
    ids: &[i32],
) -> Result<(), ApiError> {
    status_notice_monitor::Entity::delete_many()
        .filter(status_notice_monitor::Column::StatusNoticeId.eq(notice_id))
        .exec(db)
        .await?;
    let mut seen = std::collections::BTreeSet::new();
    for id in ids.iter().filter(|id| seen.insert(**id)) {
        monitor::Entity::find_by_id(*id)
            .one(db)
            .await?
            .ok_or_else(|| ApiError::invalid("영향받는 서비스를 찾을 수 없습니다"))?;
        status_notice_monitor::ActiveModel {
            status_notice_id: Set(notice_id),
            monitor_id: Set(*id),
        }
        .insert(db)
        .await?;
    }
    Ok(())
}

pub fn to_update_state(s: &NoticeState) -> NoticeUpdateState {
    match s {
        NoticeState::Investigating => NoticeUpdateState::Investigating,
        NoticeState::Identified => NoticeUpdateState::Identified,
        NoticeState::Monitoring => NoticeUpdateState::Monitoring,
        NoticeState::Resolved => NoticeUpdateState::Resolved,
    }
}

/// SCR-08-4 새 장애 공지 쓰기.
#[vespera::route(post, path = "/{id}/notices", tags = ["status-pages"], error_status = [404, 422])]
pub async fn create_notice(
    State(state): State<AppState>,
    Path(id): Path<i32>,
    Validated(Json(input)): Validated<Json<NoticeInput>>,
) -> ApiResult<NoticeItem> {
    let txn = state.db.begin().await?;
    status_page::Entity::find_by_id(id)
        .one(&txn)
        .await?
        .ok_or_else(|| ApiError::not_found("상태 페이지"))?;
    let now = Utc::now().fixed_offset();
    let n = status_notice::ActiveModel {
        status_page_id: Set(id),
        title: Set(input.title.trim().to_string()),
        state: Set(input.state.clone()),
        resolved_at: Set((input.state == NoticeState::Resolved).then_some(now)),
        incident_id: Set(input.incident_id),
        created_at: Set(now),
        ..Default::default()
    }
    .insert(&txn)
    .await?;
    let affected = if input.affected.is_empty() {
        match input.incident_id {
            Some(i) => incident::Entity::find_by_id(i)
                .one(&txn)
                .await?
                .map(|x| vec![x.monitor_id])
                .unwrap_or_default(),
            None => vec![],
        }
    } else {
        input.affected.clone()
    };
    set_affected(&txn, n.id, &affected).await?;
    status_notice_update::ActiveModel {
        status_notice_id: Set(n.id),
        state: Set(to_update_state(&input.state)),
        body: Set(input.body.trim().to_string()),
        created_at: Set(now),
        ..Default::default()
    }
    .insert(&txn)
    .await?;
    txn.commit().await?;
    let item = notices_for(&state.db, id, None)
        .await?
        .into_iter()
        .find(|x| x.id == n.id)
        .ok_or_else(|| ApiError::not_found("공지"))?;
    Ok(Json(item))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::incident;
    use crate::routes::api::public::{self, domain_check, domain_page};
    use crate::routes::api::settings::{ExternalUrlInput, put_external_url};
    use crate::routes::api::{incidents, monitors};
    use crate::services::domain_state::Look;
    use crate::services::page_for_notice;
    use crate::services::summaries::testing;
    use rstest::rstest;
    use vespera::axum::http::HeaderValue;

    const EXTERNAL: &str = "https://monitor.devfive.kr";

    struct Install {
        state: AppState,
        customer: i32,
        page: i32,
    }

    /// Two pages, and the 외부 접속 주소 above.
    async fn install() -> Install {
        let state = testing::state().await;
        let customer = testing::monitor(&state.db).await.customer_id;
        let mut it = Install {
            state,
            customer,
            page: 0,
        };
        it.external(Some(EXTERNAL)).await.unwrap();
        let other = it.add("internal", "사내 시스템").await;
        it.save(other, Some("help.devfive.kr")).await.unwrap();
        it.page = it.add("devfive", "데브파이브 서비스 상태").await;
        it
    }

    impl Install {
        async fn add(&self, slug: &str, title: &str) -> i32 {
            status_page::ActiveModel {
                customer_id: Set(self.customer),
                slug: Set(slug.to_string()),
                title: Set(title.to_string()),
                is_published: Set(true),
                created_at: Set(Utc::now().fixed_offset()),
                ..Default::default()
            }
            .insert(&self.state.db)
            .await
            .unwrap()
            .id
        }

        async fn external(&self, url: Option<&str>) -> Result<(), ApiError> {
            put_external_url(
                State(self.state.clone()),
                Validated(Json(ExternalUrlInput {
                    url: url.map(str::to_string),
                })),
            )
            .await
            .map(|_| ())
        }

        /// Saved from the admin screens opened at ops.devfive.kr.
        async fn save(&self, page: i32, domain: Option<&str>) -> Result<PageVisibility, ApiError> {
            let mut headers = HeaderMap::new();
            headers.insert(
                "x-devup24-names",
                HeaderValue::from_static("ops.devfive.kr, 127.0.0.1:3000"),
            );
            set_visibility(
                State(self.state.clone()),
                Path(page),
                headers,
                Validated(Json(PageVisibilityInput {
                    is_published: true,
                    domain: domain.map(str::to_string),
                    is_private: false,
                    password: None,
                    powered_by: true,
                })),
            )
            .await
            .map(|Json(v)| v)
        }

        async fn connect(&self, domain: &str) {
            let look = Look {
                answer: Answer::Own,
                records: None,
                leads_here: false,
            };
            page_domain::keep(
                &self.state.db,
                self.page,
                domain,
                &look,
                false,
                false,
                Utc::now(),
            )
            .await
            .unwrap();
        }
    }

    #[rstest]
    #[case::typed("status.devfive.kr", Ok("status.devfive.kr"))]
    #[case::pasted("https://Status.devfive.kr/", Ok("status.devfive.kr"))]
    #[case::path(
        "status.devfive.kr/page",
        Err("도메인만 넣어 주세요. 예: status.devfive.kr")
    )]
    #[case::taken(
        "help.devfive.kr",
        Err("‘사내 시스템’ 상태 페이지가 이미 쓰는 도메인입니다.")
    )]
    #[case::external(
        "monitor.devfive.kr",
        Err("관리 화면이 쓰는 도메인입니다. 다른 도메인을 넣어 주세요.")
    )]
    #[case::opened_at(
        "ops.devfive.kr",
        Err("관리 화면이 쓰는 도메인입니다. 다른 도메인을 넣어 주세요.")
    )]
    #[tokio::test]
    async fn a_domain_is_taken_or_refused(#[case] typed: &str, #[case] saved: Result<&str, &str>) {
        let it = install().await;
        let answer = it.save(it.page, Some(typed)).await;
        let said = answer
            .map(|v| v.domain.map(|d| (d.domain, d.state)))
            .map_err(|e| e.message);
        assert_eq!(
            said,
            saved
                .map(|d| Some((d.to_string(), DomainState::Checking)))
                .map_err(str::to_string)
        );
    }

    /// 08-6-6-2: without the 외부 접속 주소 the domain stays and goes on opening; it can only be
    /// taken away.
    #[rstest]
    #[case::kept(Some("status.devfive.kr"), Ok(Some("status.devfive.kr")))]
    #[case::changed(Some("new.devfive.kr"), Err("외부 접속 주소를 먼저 넣어 주세요"))]
    #[case::taken_away(None, Ok(None))]
    #[case::emptied(Some(" "), Ok(None))]
    #[tokio::test]
    async fn without_an_external_address_it_can_only_go(
        #[case] typed: Option<&str>,
        #[case] left: Result<Option<&str>, &str>,
    ) {
        let it = install().await;
        it.save(it.page, Some("status.devfive.kr")).await.unwrap();
        it.connect("status.devfive.kr").await;
        it.external(None).await.unwrap();
        let answer = it.save(it.page, typed).await;
        assert!(answer.as_ref().map_or(true, |v| v.wanted.is_none()));
        assert_eq!(
            answer
                .map(|v| v.domain.map(|d| (d.domain, d.state)))
                .map_err(|e| e.message),
            left.map(|d| d.map(|d| (d.to_string(), DomainState::Connected)))
                .map_err(str::to_string)
        );
    }

    /// The other way round: the admin screens are not moved to a page's domain.
    #[rstest]
    #[case::of_a_page(
        "https://help.devfive.kr",
        Err("상태 페이지 ‘사내 시스템’이 쓰는 도메인입니다. 다른 주소를 넣어 주세요.")
    )]
    #[case::with_a_port(
        "https://help.devfive.kr:8443",
        Err("상태 페이지 ‘사내 시스템’이 쓰는 도메인입니다. 다른 주소를 넣어 주세요.")
    )]
    #[case::another("https://admin.devfive.kr", Ok(()))]
    #[case::ip("http://203.0.113.10:3000", Ok(()))]
    #[tokio::test]
    async fn the_external_address_is_not_a_pages_domain(
        #[case] url: &str,
        #[case] saved: Result<(), &str>,
    ) {
        let it = install().await;
        let answer = it.external(Some(url)).await.map_err(|e| e.message);
        assert_eq!(answer, saved.map_err(str::to_string));
    }

    /// A page made is published at once; 내용 · [저장] of one that is not leaves it so (FR-030).
    #[tokio::test]
    async fn only_the_switch_publishes_a_page() {
        let it = install().await;
        let input = |title: &str| {
            let body = serde_json::json!({
                "customerId": it.customer, "slug": "not-yet", "title": title, "monitors": [],
            });
            Validated(Json(
                serde_json::from_value::<StatusPageInput>(body).unwrap(),
            ))
        };
        let state = || State(it.state.clone());
        let Json(page) = create(state(), input("준비 중")).await.unwrap();
        assert!(page.is_published);
        let _ = create_notice(
            state(),
            Path(page.id),
            Validated(Json(NoticeInput {
                title: "결제 지연".to_string(),
                state: NoticeState::Investigating,
                body: "확인하고 있습니다.".to_string(),
                incident_id: None,
                affected: vec![],
            })),
        )
        .await
        .unwrap();
        let switch = async |on: bool| {
            let input = PageVisibilityInput {
                is_published: on,
                domain: None,
                is_private: false,
                password: None,
                powered_by: true,
            };
            let to = (state(), Path(page.id), HeaderMap::new());
            let Json(v) = set_visibility(to.0, to.1, to.2, Validated(Json(input)))
                .await
                .unwrap();
            (v.is_published, v.active_notice_count)
        };
        let opens = async || {
            let (slug, asked) = (Path("not-yet".to_string()), serde_json::json!({}));
            let asked = Query(serde_json::from_value(asked).unwrap());
            public::status_page(state(), slug, asked, HeaderMap::new())
                .await
                .is_ok()
        };
        assert!(opens().await);
        assert_eq!(switch(false).await, (false, 1));
        assert!(!opens().await);
        let Json(saved) = update(state(), Path(page.id), input("서비스 상태"))
            .await
            .unwrap();
        assert_eq!(
            (saved.title.as_str(), saved.is_published),
            ("서비스 상태", false)
        );
        assert_eq!(switch(true).await, (true, 1));
        assert!(opens().await);
    }

    /// The first of two pages showing a monitor, while it is not published (명세 31:50742).
    #[rstest]
    #[case::a_published_one_first([false, true], Some(1))]
    #[case::the_first_of_two_published([true, true], Some(0))]
    #[case::else_the_first_of_the_others([false, false], Some(0))]
    #[tokio::test]
    async fn a_notice_goes_where_somebody_sees_it(
        #[case] published: [bool; 2],
        #[case] goes: Option<usize>,
    ) {
        let it = install().await;
        let db = &it.state.db;
        let shown = monitor::Entity::find().one(db).await.unwrap().unwrap().id;
        assert_eq!(page_for_notice(db, shown).await.unwrap(), None);
        let pages = [it.page, it.add("second", "두 번째").await];
        for (id, on) in pages.into_iter().zip(published) {
            let page = status_page::Entity::find_by_id(id).one(db).await;
            let mut page = page.unwrap().unwrap().into_active_model();
            page.is_published = Set(on);
            page.update(db).await.unwrap();
            status_page_monitor::ActiveModel {
                status_page_id: Set(id),
                monitor_id: Set(shown),
                sort_order: Set(0),
                ..Default::default()
            }
            .insert(db)
            .await
            .unwrap();
        }
        let of_monitor = monitors::impact(State(it.state.clone()), Path(shown)).await;
        let outage = incident::ActiveModel {
            monitor_id: Set(shown),
            started_at: Set(Utc::now().fixed_offset()),
            created_at: Set(Utc::now().fixed_offset()),
            ..Default::default()
        };
        let outage = outage.insert(db).await.unwrap().id;
        let of_outage = incidents::get_one(State(it.state.clone()), Path(outage)).await;
        let goes = goes.map(|n| pages[n]);
        assert_eq!(of_monitor.unwrap().0.status_page_id, goes);
        assert_eq!(of_outage.unwrap().0.status_page_id, goes);
    }

    /// 결과는 표시일 뿐이고, 그 도메인으로 들어온 요청에는 늘 상태 페이지를 보여 줍니다.
    #[tokio::test]
    async fn a_domain_opens_its_page_before_anybody_looked() {
        let it = install().await;
        it.save(it.page, Some("status.devfive.kr")).await.unwrap();
        let slug = |name: &str| domain_page(State(it.state.clone()), Path(name.to_string()));
        let Json(page) = slug("Status.devfive.kr").await.unwrap();
        assert!(page.slug == "devfive" && page.powered_by);
        let db = &it.state.db;
        let page = status_page::Entity::find_by_id(it.page).one(db).await;
        let mut plain = page.unwrap().unwrap().into_active_model();
        plain.powered_by_hidden = Set(Some(true));
        plain.update(db).await.unwrap();
        assert!(!slug("status.devfive.kr").await.unwrap().0.powered_by);
        assert_eq!(slug("monitor.devfive.kr").await.unwrap_err().status, 404);
        it.save(it.page, None).await.unwrap();
        assert_eq!(slug("status.devfive.kr").await.unwrap_err().status, 404);
    }

    #[tokio::test]
    async fn the_check_answers_with_the_names_it_was_asked_by() {
        let mut headers = HeaderMap::new();
        headers.insert(
            "x-devup24-names",
            HeaderValue::from_static("127.0.0.1:3000,status.devfive.kr"),
        );
        let Json(answer) = domain_check(headers).await.unwrap();
        let told = |domain| page_domain::read_proof(&answer.proof, domain, Utc::now());
        assert_eq!(told("status.devfive.kr"), Answer::Own);
        assert_eq!(told("help.devfive.kr"), Answer::OwnByAnotherName);
    }
}
