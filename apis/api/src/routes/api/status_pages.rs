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
use crate::services::page_door::MIN_PASSWORD_CHARS;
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
    #[serde(default = "yes")]
    #[garde(skip)]
    pub is_published: bool,
    /// Shown monitors in display order.
    #[serde(default)]
    #[garde(length(max = 200))]
    pub monitors: Vec<PageMonitor>,
}

fn yes() -> bool {
    true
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
        let active_notice_count = status_notice::Entity::find()
            .filter(status_notice::Column::StatusPageId.eq(p.id))
            .filter(status_notice::Column::ResolvedAt.is_null())
            .count(&state.db)
            .await? as i64;
        out.push(StatusPageItem {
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
    Ok(StatusPageDetail {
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

#[vespera::route(post, tags = ["status-pages"], error_status = [404, 409, 422])]
pub async fn create(
    State(state): State<AppState>,
    Validated(Json(input)): Validated<Json<StatusPageInput>>,
) -> ApiResult<StatusPageDetail> {
    let txn = state.db.begin().await?;
    check_input(&txn, &input, None).await?;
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
        is_published: Set(input.is_published),
        created_at: Set(Utc::now().fixed_offset()),
        ..Default::default()
    }
    .insert(&txn)
    .await?;
    replace_monitors(&txn, p.id, &input.monitors).await?;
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
    if p.customer_id != input.customer_id {
        return Err(ApiError::invalid("상태 페이지의 고객은 바꿀 수 없습니다"));
    }
    check_input(&txn, &input, Some(id)).await?;
    let mut am = p.into_active_model();
    am.slug = Set(input.slug.clone());
    am.title = Set(input.title.trim().to_string());
    am.description = Set(input.description.clone().filter(|d| !d.trim().is_empty()));
    am.logo_url = Set(input.logo_url.clone().filter(|d| !d.is_empty()));
    am.logo_alt = Set(trimmed(&input.logo_alt));
    am.language = Set(input.language.clone());
    am.timezone = Set(trimmed(&input.timezone));
    am.footer = Set(trimmed(&input.footer));
    am.is_published = Set(input.is_published);
    am.updated_at = Set(Some(Utc::now().fixed_offset()));
    am.update(&txn).await?;
    replace_monitors(&txn, id, &input.monitors).await?;
    let d = detail(&txn, id).await?;
    txn.commit().await?;
    Ok(Json(d))
}

/// 공개 설정 (SCR-08-6). The password itself is never told, only that there is one.
#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct PageVisibility {
    pub is_private: bool,
    pub has_password: bool,
    /// 'Powered by Devup24' 보이기.
    pub powered_by: bool,
}

#[derive(Debug, Deserialize, Schema, Validate)]
#[serde(rename_all = "camelCase")]
pub struct PageVisibilityInput {
    #[garde(skip)]
    pub is_private: bool,
    /// A new password; none or empty keeps the one there is. Read only with isPrivate.
    #[garde(length(chars, max = 128))]
    pub password: Option<String>,
    #[garde(skip)]
    pub powered_by: bool,
}

fn visibility_of(p: &status_page::Model) -> PageVisibility {
    PageVisibility {
        is_private: p.is_private == Some(true),
        has_password: p.password_hash.is_some(),
        powered_by: p.powered_by_hidden != Some(true),
    }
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
    Ok(Json(visibility_of(&p)))
}

#[vespera::route(put, path = "/{id}/visibility", tags = ["status-pages"], error_status = [404, 422])]
pub async fn set_visibility(
    State(state): State<AppState>,
    Path(id): Path<i32>,
    Validated(Json(input)): Validated<Json<PageVisibilityInput>>,
) -> ApiResult<PageVisibility> {
    let p = status_page::Entity::find_by_id(id)
        .one(&state.db)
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
    let mut am = p.into_active_model();
    if let Some(password) = password {
        am.password_hash = Set(Some(auth::hash_password(password)?));
    } else if !input.is_private {
        am.password_hash = Set(None);
    }
    am.is_private = Set(Some(input.is_private));
    am.powered_by_hidden = Set(Some(!input.powered_by));
    am.updated_at = Set(Some(Utc::now().fixed_offset()));
    Ok(Json(visibility_of(&am.update(&state.db).await?)))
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
