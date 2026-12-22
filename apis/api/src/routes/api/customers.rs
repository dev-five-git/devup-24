//! Customers group monitors, channels and status pages (SCR-03-5 고객 바꾸기, SCR-11 고객 관리).

use std::collections::HashMap;

use chrono::Utc;
use garde::Validate;
use sea_orm::sea_query::{Expr, Func, SimpleExpr};
use sea_orm::{
    ActiveModelTrait, ColumnTrait, ConnectionTrait, EntityTrait, IntoActiveModel, PaginatorTrait,
    QueryFilter, QueryOrder, QuerySelect, Set, TransactionTrait,
};
use serde::{Deserialize, Serialize};
use vespera::Schema;
use vespera::Validated;
use vespera::axum::Json;
use vespera::axum::extract::{Path, Query, State};

use crate::error::{ApiError, ApiResult};
use crate::models::monitor::MonitorStatus;
use crate::models::{api_key, customer, maintenance, monitor, notification_channel, status_page};
use crate::routes::api::monitors::Deleted;
use crate::services::headers;
use crate::services::settings::valid_timezone;
use crate::utils::AppState;

#[derive(Debug, Clone, Default, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct CustomerItem {
    pub id: i32,
    pub name: String,
    pub description: Option<String>,
    /// IANA time zone of its screens; null uses the install's.
    pub timezone: Option<String>,
    pub is_default: bool,
    pub monitor_count: i64,
    /// Monitors in 장애 now (지금 장애).
    pub down_count: i64,
    pub status_page_count: i64,
}

#[derive(Debug, Deserialize, Schema, Validate)]
#[serde(rename_all = "camelCase")]
pub struct CustomerInput {
    #[garde(length(chars, min = 1, max = 50))]
    pub name: String,
    #[garde(length(chars, max = 200))]
    pub description: Option<String>,
    /// IANA time zone, e.g. "Asia/Seoul"; null uses the install's.
    #[garde(length(chars, max = 64))]
    pub timezone: Option<String>,
}

/// The input as it is stored: trimmed, and empty text as none.
struct Cleaned {
    name: String,
    description: Option<String>,
    timezone: Option<String>,
}

fn clean(input: CustomerInput) -> Result<Cleaned, ApiError> {
    let text = |v: Option<String>| v.map(|t| t.trim().to_string()).filter(|t| !t.is_empty());
    let name = input.name.trim().to_string();
    if name.is_empty() {
        return Err(ApiError::invalid("고객 이름을 넣어 주세요"));
    }
    let timezone = text(input.timezone);
    if timezone.as_deref().is_some_and(|tz| !valid_timezone(tz)) {
        return Err(ApiError::invalid("시간대 형식이 틀렸습니다"));
    }
    Ok(Cleaned {
        name,
        description: text(input.description),
        timezone,
    })
}

/// 고객 이름은 한 설치본 안에서 겹칠 수 없다 (FR-003).
async fn ensure_name_free<C: ConnectionTrait>(
    db: &C,
    name: &str,
    own_id: Option<i32>,
) -> Result<(), ApiError> {
    let taken = customer::Entity::find()
        .filter(customer::Column::Name.eq(name))
        .one(db)
        .await?
        .is_some_and(|c| Some(c.id) != own_id);
    if taken {
        return Err(ApiError::conflict(
            "duplicate_name",
            "같은 이름의 고객이 이미 있습니다",
        ));
    }
    Ok(())
}

async fn items<C: ConnectionTrait>(
    db: &C,
    rows: Vec<customer::Model>,
) -> Result<Vec<CustomerItem>, ApiError> {
    // As the dashboard counts them: 확인 멈춤 is not 장애.
    let mut counts: HashMap<i32, (i64, i64)> = HashMap::new();
    for m in monitor::Entity::find().all(db).await? {
        let (all, down) = counts.entry(m.customer_id).or_default();
        *all += 1;
        if m.status == MonitorStatus::Down && !headers::stops_checks(&m) {
            *down += 1;
        }
    }
    let pages: HashMap<i32, i64> = status_page::Entity::find()
        .select_only()
        .column(status_page::Column::CustomerId)
        .column_as(
            SimpleExpr::from(Func::count(Expr::col(status_page::Column::Id))),
            "n",
        )
        .group_by(status_page::Column::CustomerId)
        .into_tuple::<(i32, i64)>()
        .all(db)
        .await?
        .into_iter()
        .collect();
    let of = |id: i32| counts.get(&id).copied().unwrap_or_default();
    Ok(rows
        .into_iter()
        .map(|c| CustomerItem {
            monitor_count: of(c.id).0,
            down_count: of(c.id).1,
            status_page_count: pages.get(&c.id).copied().unwrap_or(0),
            id: c.id,
            name: c.name,
            description: c.description,
            timezone: c.timezone,
            is_default: c.is_default,
        })
        .collect())
}

async fn item<C: ConnectionTrait>(db: &C, row: customer::Model) -> Result<CustomerItem, ApiError> {
    Ok(items(db, vec![row]).await?.pop().unwrap_or_default())
}

async fn find<C: ConnectionTrait>(db: &C, id: i32) -> Result<customer::Model, ApiError> {
    customer::Entity::find_by_id(id)
        .one(db)
        .await?
        .ok_or_else(|| ApiError::not_found("고객"))
}

#[vespera::route(get, tags = ["customers"])]
pub async fn list(State(state): State<AppState>) -> ApiResult<Vec<CustomerItem>> {
    let rows = customer::Entity::find()
        .order_by_desc(customer::Column::IsDefault)
        .order_by_asc(customer::Column::Name)
        .all(&state.db)
        .await?;
    Ok(Json(items(&state.db, rows).await?))
}

/// Puts a new customer in.
pub async fn add<C: ConnectionTrait>(
    db: &C,
    input: CustomerInput,
) -> Result<customer::Model, ApiError> {
    let input = clean(input)?;
    ensure_name_free(db, &input.name, None).await?;
    Ok(customer::ActiveModel {
        name: Set(input.name),
        description: Set(input.description),
        timezone: Set(input.timezone),
        is_default: Set(false),
        created_at: Set(Utc::now().fixed_offset()),
        ..Default::default()
    }
    .insert(db)
    .await?)
}

#[vespera::route(post, tags = ["customers"], error_status = [409, 422])]
pub async fn create(
    State(state): State<AppState>,
    Validated(Json(input)): Validated<Json<CustomerInput>>,
) -> ApiResult<CustomerItem> {
    let row = add(&state.db, input).await?;
    Ok(Json(item(&state.db, row).await?))
}

#[vespera::route(put, path = "/{id}", tags = ["customers"], error_status = [404, 409, 422])]
pub async fn update(
    State(state): State<AppState>,
    Path(id): Path<i32>,
    Validated(Json(input)): Validated<Json<CustomerInput>>,
) -> ApiResult<CustomerItem> {
    let input = clean(input)?;
    let row = find(&state.db, id).await?;
    ensure_name_free(&state.db, &input.name, Some(id)).await?;
    let mut am = row.into_active_model();
    am.name = Set(input.name);
    am.description = Set(input.description);
    am.timezone = Set(input.timezone);
    am.updated_at = Set(Some(Utc::now().fixed_offset()));
    let row = am.update(&state.db).await?;
    Ok(Json(item(&state.db, row).await?))
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct CustomerImpact {
    pub monitors: u64,
    pub status_pages: u64,
    /// 점검 일정, with those over but still in the list (30 days).
    pub maintenances: u64,
    pub channels: u64,
    pub api_keys: u64,
}

/// SCR-11-3: what deleting the customer removes with it.
#[vespera::route(get, path = "/{id}/impact", tags = ["customers"], error_status = [404])]
pub async fn impact(
    State(state): State<AppState>,
    Path(id): Path<i32>,
) -> ApiResult<CustomerImpact> {
    find(&state.db, id).await?;
    Ok(Json(CustomerImpact {
        monitors: monitor::Entity::find()
            .filter(monitor::Column::CustomerId.eq(id))
            .count(&state.db)
            .await?,
        status_pages: status_page::Entity::find()
            .filter(status_page::Column::CustomerId.eq(id))
            .count(&state.db)
            .await?,
        maintenances: maintenance::Entity::find()
            .filter(maintenance::Column::CustomerId.eq(id))
            .count(&state.db)
            .await?,
        channels: notification_channel::Entity::find()
            .filter(notification_channel::Column::CustomerId.eq(id))
            .count(&state.db)
            .await?,
        api_keys: api_key::Entity::find()
            .filter(api_key::Column::CustomerId.eq(id))
            .count(&state.db)
            .await?,
    }))
}

#[derive(Debug, Deserialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct CustomerDelete {
    /// The customer's name typed again, to confirm.
    pub name: String,
}

/// Deletes the customer with everything it has, or nothing at all (FR-003). The last customer
/// stays.
#[vespera::route(delete, path = "/{id}", tags = ["customers"], error_status = [404, 409, 422])]
pub async fn delete(
    State(state): State<AppState>,
    Path(id): Path<i32>,
    Query(confirm): Query<CustomerDelete>,
) -> ApiResult<Deleted> {
    let txn = state.db.begin().await?;
    let row = find(&txn, id).await?;
    if confirm.name.trim() != row.name {
        return Err(ApiError::invalid("고객 이름이 다릅니다"));
    }
    let next = customer::Entity::find()
        .filter(customer::Column::Id.ne(id))
        .order_by_asc(customer::Column::Id)
        .one(&txn)
        .await?
        .ok_or_else(|| ApiError::conflict("last_customer", "고객이 하나뿐이라 지울 수 없습니다"))?;
    let monitor_ids: Vec<i32> = monitor::Entity::find()
        .select_only()
        .column(monitor::Column::Id)
        .filter(monitor::Column::CustomerId.eq(id))
        .into_tuple()
        .all(&txn)
        .await?;
    // monitor.customer_id is ON DELETE RESTRICT; the rest goes with the customer.
    monitor::Entity::delete_many()
        .filter(monitor::Column::CustomerId.eq(id))
        .exec(&txn)
        .await?;
    let was_default = row.is_default;
    customer::Entity::delete_by_id(id).exec(&txn).await?;
    if was_default {
        let mut am = next.into_active_model();
        am.is_default = Set(true);
        am.update(&txn).await?;
    }
    txn.commit().await?;
    for monitor_id in monitor_ids {
        state.engine.remove(monitor_id);
    }
    Ok(Json(Deleted { id }))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::services::summaries::testing::{self, state};
    use rstest::rstest;
    use vespera::axum::http::StatusCode;

    fn input(name: &str, timezone: Option<&str>) -> Validated<Json<CustomerInput>> {
        Validated(Json(CustomerInput {
            name: name.to_string(),
            description: Some("  ".to_string()),
            timezone: timezone.map(str::to_string),
        }))
    }

    fn code(e: ApiError) -> (u16, String) {
        (e.status, e.code)
    }

    async fn remove(state: &AppState, id: i32, name: &str) -> ApiResult<Deleted> {
        delete(
            State(state.clone()),
            Path(id),
            Query(CustomerDelete {
                name: name.to_string(),
            }),
        )
        .await
    }

    #[tokio::test]
    async fn names_are_trimmed_and_never_repeat() {
        let state = state().await;
        let Json(a) = create(State(state.clone()), input(" 가나다 ", None))
            .await
            .unwrap();
        assert_eq!((a.name.as_str(), a.description), ("가나다", None));
        let Json(b) = create(State(state.clone()), input("라마바", Some("Europe/London")))
            .await
            .unwrap();
        assert_eq!(b.timezone.as_deref(), Some("Europe/London"));
        let taken = (409, "duplicate_name".to_string());
        let again = create(State(state.clone()), input("가나다", None)).await;
        assert_eq!(code(again.unwrap_err()), taken);
        let renamed = update(State(state.clone()), Path(b.id), input("가나다", None)).await;
        assert_eq!(code(renamed.unwrap_err()), taken);
        // Its own name is not taken; an empty time zone goes back to the install's.
        let Json(b) = update(State(state.clone()), Path(b.id), input("라마바", Some("")))
            .await
            .unwrap();
        assert_eq!(b.timezone, None);
        let missing = update(State(state), Path(99), input("없음", None)).await;
        assert_eq!(missing.unwrap_err().status, StatusCode::NOT_FOUND);
    }

    #[rstest]
    #[case::blank_name("  ", None)]
    #[case::bad_zone("사아자", Some("Asia/서울"))]
    #[tokio::test]
    async fn refuses(#[case] name: &str, #[case] timezone: Option<&str>) {
        let refused = create(State(state().await), input(name, timezone)).await;
        assert_eq!(
            refused.unwrap_err().status,
            StatusCode::UNPROCESSABLE_ENTITY
        );
    }

    #[tokio::test]
    async fn deleting_takes_everything_of_that_customer_only() {
        let state = state().await;
        // 요약 시험, with one monitor and a check.
        let m = testing::monitor(&state.db).await;
        testing::check(&state.db, m.id, Utc::now(), Some(10), false).await;
        let last = remove(&state, m.customer_id, "요약 시험").await;
        assert_eq!(code(last.unwrap_err()), (409, "last_customer".to_string()));
        let Json(other) = create(State(state.clone()), input("남는 고객", None))
            .await
            .unwrap();
        let key = api_key::ActiveModel {
            customer_id: Set(m.customer_id),
            name: Set("배포 자동화".to_string()),
            starts_with: Set("d24_7Fa2".to_string()),
            key_hash: Set("시험".to_string()),
            role: Set(api_key::ApiKeyRole::Read),
            created_at: Set(Utc::now().fixed_offset()),
            ..Default::default()
        };
        key.insert(&state.db).await.unwrap();
        for customer_id in [m.customer_id, m.customer_id, other.id] {
            maintenance::ActiveModel {
                customer_id: Set(customer_id),
                title: Set("서버 점검".to_string()),
                timezone: Set("Asia/Seoul".to_string()),
                by_tag: Set(false),
                notice_days: Set(7),
                created_at: Set(Utc::now().fixed_offset()),
                ..Default::default()
            }
            .insert(&state.db)
            .await
            .unwrap();
        }
        let Json(before) = impact(State(state.clone()), Path(m.customer_id))
            .await
            .unwrap();
        assert_eq!(
            (
                before.monitors,
                before.status_pages,
                before.maintenances,
                before.channels
            ),
            (1, 0, 2, 0)
        );
        assert_eq!(before.api_keys, 1);

        let typo = remove(&state, m.customer_id, "요약").await;
        assert_eq!(typo.unwrap_err().status, StatusCode::UNPROCESSABLE_ENTITY);
        let Json(all) = list(State(state.clone())).await.unwrap();
        assert_eq!(all.len(), 2);
        assert_eq!(
            all.iter().map(|c| c.monitor_count).sum::<i64>(),
            1,
            "a refused delete removes nothing"
        );

        let Json(deleted) = remove(&state, m.customer_id, " 요약 시험 ").await.unwrap();
        assert_eq!(deleted.id, m.customer_id);
        let Json(all) = list(State(state.clone())).await.unwrap();
        assert_eq!(all.len(), 1);
        assert_eq!((all[0].id, all[0].monitor_count), (other.id, 0));
        assert_eq!(api_key::Entity::find().count(&state.db).await.unwrap(), 0);
        let left = maintenance::Entity::find().all(&state.db).await.unwrap();
        assert_eq!(
            left.iter().map(|x| x.customer_id).collect::<Vec<_>>(),
            [other.id]
        );
        let gone = impact(State(state), Path(m.customer_id)).await;
        assert_eq!(gone.unwrap_err().status, StatusCode::NOT_FOUND);
    }
}
