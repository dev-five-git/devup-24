//! API 키 관리 (FR-040, SCR-12). Only the session of an admin opens these: no key makes or changes one.

use chrono::{DateTime, NaiveDate, Utc};
use chrono_tz::Tz;
use garde::Validate;
use sea_orm::{
    ActiveModelTrait, ColumnTrait, ConnectionTrait, EntityTrait, IntoActiveModel, QueryFilter,
    QueryOrder, Set, TransactionTrait,
};
use serde::{Deserialize, Serialize};
use vespera::Schema;
use vespera::Validated;
use vespera::axum::Json;
use vespera::axum::extract::{Path, Query, State};
use vespera::axum::http::HeaderMap;

use crate::auth::sha256_hex;
use crate::error::{ApiError, ApiResult};
use crate::models::api_key::{self, ApiKeyRole};
use crate::models::api_key_event::ApiKeyEventKind;
use crate::models::customer;
use crate::routes::api::monitors::Deleted;
use crate::services::api_keys::{self, KeyState};
use crate::services::{login_log, settings};
use crate::utils::AppState;

#[derive(Debug, Clone, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct ApiKeyItem {
    pub id: i32,
    pub customer_id: i32,
    pub name: String,
    /// 앞 8자리, e.g. "d24_7Fa2". The rest is not kept.
    pub starts_with: String,
    pub role: ApiKeyRole,
    /// The last day it works, "2027-12-21", on the clocks of its customer. null: 만료 없음.
    pub expires_on: Option<String>,
    /// 0 on that day, below 0 after it.
    pub days_left: Option<i64>,
    pub last_used_at: Option<DateTime<Utc>>,
    pub state: KeyState,
}

#[derive(Debug, Deserialize, Schema, Validate)]
#[serde(rename_all = "camelCase")]
pub struct ApiKeyInput {
    #[garde(skip)]
    pub customer_id: i32,
    #[garde(length(chars, min = 1, max = 50))]
    pub name: String,
    #[garde(skip)]
    pub role: ApiKeyRole,
    /// "2027-12-21"; null: 만료 없음.
    #[garde(length(max = 10))]
    pub expires_on: Option<String>,
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct ApiKeyIssued {
    /// The key itself. Told here and never again.
    pub key: String,
    pub item: ApiKeyItem,
}

#[derive(Debug, Deserialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct ApiKeySwitch {
    pub on: bool,
}

#[derive(Debug, Deserialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct ApiKeysQuery {
    /// Those of one customer; without it all of them (전체 보기).
    pub customer_id: Option<i32>,
}

async fn zone_of<C: ConnectionTrait>(db: &C, customer_id: i32) -> Result<Tz, ApiError> {
    Ok(settings::timezone_of(db, Some(customer_id))
        .await?
        .parse()
        .unwrap_or(chrono_tz::Asia::Seoul))
}

async fn item<C: ConnectionTrait>(
    db: &C,
    row: api_key::Model,
    now: DateTime<Utc>,
) -> Result<ApiKeyItem, ApiError> {
    let zone = zone_of(db, row.customer_id).await?;
    let last = row.expires_at.map(|at| at.with_timezone(&Utc));
    Ok(ApiKeyItem {
        state: api_keys::state(&row, now),
        expires_on: last.map(|at| at.with_timezone(&zone).date_naive().to_string()),
        days_left: last.map(|at| api_keys::days_left(at, zone, now)),
        last_used_at: row.last_used_at.map(|at| at.with_timezone(&Utc)),
        id: row.id,
        customer_id: row.customer_id,
        name: row.name,
        starts_with: row.starts_with,
        role: row.role,
    })
}

async fn find<C: ConnectionTrait>(db: &C, id: i32) -> Result<api_key::Model, ApiError> {
    api_key::Entity::find_by_id(id)
        .one(db)
        .await?
        .ok_or_else(|| ApiError::not_found("API 키"))
}

/// 보안 기록: the names as they are now, which stay when the key or its customer is deleted.
async fn tell<C: ConnectionTrait>(
    db: &C,
    headers: &HeaderMap,
    kind: ApiKeyEventKind,
    key: &api_key::Model,
) -> Result<(), ApiError> {
    let customer = customer::Entity::find_by_id(key.customer_id)
        .one(db)
        .await?
        .map(|c| c.name)
        .unwrap_or_default();
    login_log::record_key(
        db,
        kind,
        login_log::address(headers),
        format!("{} · {customer}", key.name),
    )
    .await?;
    Ok(())
}

/// The newest first.
#[vespera::route(get, tags = ["api-keys"])]
pub async fn list(
    State(state): State<AppState>,
    Query(q): Query<ApiKeysQuery>,
) -> ApiResult<Vec<ApiKeyItem>> {
    let mut rows = api_key::Entity::find().order_by_desc(api_key::Column::Id);
    if let Some(id) = q.customer_id {
        rows = rows.filter(api_key::Column::CustomerId.eq(id));
    }
    let now = Utc::now();
    let mut items = Vec::new();
    for row in rows.all(&state.db).await? {
        items.push(item(&state.db, row, now).await?);
    }
    Ok(Json(items))
}

#[vespera::route(post, tags = ["api-keys"], error_status = [404, 422])]
pub async fn issue(
    State(state): State<AppState>,
    headers: HeaderMap,
    Validated(Json(input)): Validated<Json<ApiKeyInput>>,
) -> ApiResult<ApiKeyIssued> {
    let now = Utc::now();
    let name = input.name.trim().to_string();
    if name.is_empty() {
        return Err(ApiError::invalid("키 이름을 넣어 주세요"));
    }
    let txn = state.db.begin().await?;
    customer::Entity::find_by_id(input.customer_id)
        .one(&txn)
        .await?
        .ok_or_else(|| ApiError::not_found("고객"))?;
    let zone = zone_of(&txn, input.customer_id).await?;
    let expires_at = match input.expires_on.as_deref() {
        None => None,
        Some(day) => Some(
            day.parse::<NaiveDate>()
                .ok()
                .and_then(|day| api_keys::last_second(day, zone))
                .filter(|last| *last >= now)
                .ok_or_else(|| ApiError::invalid("만료일은 오늘이거나 그 뒤여야 합니다"))?
                .fixed_offset(),
        ),
    };
    let key = api_keys::random_key();
    let row = api_key::ActiveModel {
        customer_id: Set(input.customer_id),
        name: Set(name),
        key_hash: Set(sha256_hex(&key)),
        starts_with: Set(api_keys::starts_with(&key)),
        role: Set(input.role),
        expires_at: Set(expires_at),
        created_at: Set(now.fixed_offset()),
        ..Default::default()
    }
    .insert(&txn)
    .await?;
    tell(&txn, &headers, ApiKeyEventKind::Issued, &row).await?;
    let item = item(&txn, row, now).await?;
    txn.commit().await?;
    Ok(Json(ApiKeyIssued { key, item }))
}

/// [끄기] and [켜기]. An expired one stays as it is.
#[vespera::route(put, path = "/{id}", tags = ["api-keys"], error_status = [404, 409])]
pub async fn turn(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<i32>,
    Json(input): Json<ApiKeySwitch>,
) -> ApiResult<ApiKeyItem> {
    let now = Utc::now();
    let txn = state.db.begin().await?;
    let row = find(&txn, id).await?;
    let wanted = if input.on {
        KeyState::On
    } else {
        KeyState::Off
    };
    let row = match api_keys::state(&row, now) {
        KeyState::Expired => {
            return Err(ApiError::conflict(
                "expired",
                "만료된 키입니다. 새로 발급해 주세요",
            ));
        }
        // Already so: pressed twice, or in another window.
        now_is if now_is == wanted => row,
        _ => {
            let mut am = row.into_active_model();
            am.turned_off_at = Set((!input.on).then(|| now.fixed_offset()));
            let row = am.update(&txn).await?;
            let kind = if input.on {
                ApiKeyEventKind::On
            } else {
                ApiKeyEventKind::Off
            };
            tell(&txn, &headers, kind, &row).await?;
            row
        }
    };
    let item = item(&txn, row, now).await?;
    txn.commit().await?;
    Ok(Json(item))
}

/// Only one that no longer works: off or expired.
#[vespera::route(delete, path = "/{id}", tags = ["api-keys"], error_status = [404, 409])]
pub async fn delete(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<i32>,
) -> ApiResult<Deleted> {
    let txn = state.db.begin().await?;
    let row = find(&txn, id).await?;
    if api_keys::state(&row, Utc::now()) == KeyState::On {
        return Err(ApiError::conflict("still_on", "먼저 키를 꺼 주세요"));
    }
    tell(&txn, &headers, ApiKeyEventKind::Deleted, &row).await?;
    api_key::Entity::delete_by_id(id).exec(&txn).await?;
    txn.commit().await?;
    Ok(Json(Deleted { id }))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::{api_key_event, monitor};
    use crate::services::summaries::testing::{self, state};
    use rstest::rstest;

    /// With a customer ("요약 시험").
    async fn start() -> (AppState, i32) {
        let state = state().await;
        let customer_id = testing::monitor(&state.db).await.customer_id;
        (state, customer_id)
    }

    async fn issued(
        state: &AppState,
        customer_id: i32,
        name: &str,
        expires_on: Option<&str>,
    ) -> ApiResult<ApiKeyIssued> {
        issue(
            State(state.clone()),
            HeaderMap::new(),
            Validated(Json(ApiKeyInput {
                customer_id,
                name: name.to_string(),
                role: ApiKeyRole::Read,
                expires_on: expires_on.map(str::to_string),
            })),
        )
        .await
    }

    async fn turned(state: &AppState, id: i32, on: bool) -> ApiResult<ApiKeyItem> {
        turn(
            State(state.clone()),
            HeaderMap::new(),
            Path(id),
            Json(ApiKeySwitch { on }),
        )
        .await
    }

    async fn deleted(state: &AppState, id: i32) -> ApiResult<Deleted> {
        delete(State(state.clone()), HeaderMap::new(), Path(id)).await
    }

    async fn told(state: &AppState) -> Vec<(ApiKeyEventKind, String)> {
        api_key_event::Entity::find()
            .order_by_asc(api_key_event::Column::Id)
            .all(&state.db)
            .await
            .unwrap()
            .into_iter()
            .map(|e| (e.kind, e.note))
            .collect()
    }

    #[tokio::test]
    async fn a_key_is_told_once_and_everything_done_with_it_is_recorded() {
        let (state, customer_id) = start().await;
        let Json(new) = issued(&state, customer_id, " 배포 자동화 ", None)
            .await
            .unwrap();
        assert_eq!(new.item.name, "배포 자동화");
        assert_eq!(new.key[..8], new.item.starts_with);
        let row = find(&state.db, new.item.id).await.unwrap();
        assert_eq!(row.key_hash, sha256_hex(&new.key));
        assert!(!format!("{row:?}").contains(&new.key));

        let id = new.item.id;
        let on = deleted(&state, id).await.unwrap_err();
        assert_eq!((on.status, on.code.as_str()), (409, "still_on"));
        // Twice off is one off.
        for _ in 0..2 {
            let Json(off) = turned(&state, id, false).await.unwrap();
            assert_eq!(off.state, KeyState::Off);
        }
        let Json(on) = turned(&state, id, true).await.unwrap();
        assert_eq!(on.state, KeyState::On);
        let _ = turned(&state, id, false).await.unwrap();
        let _ = deleted(&state, id).await.unwrap();
        assert_eq!(deleted(&state, id).await.unwrap_err().status, 404);

        use ApiKeyEventKind::*;
        let kinds = [Issued, Off, On, Off, Deleted];
        // The names stay when the customer goes as well.
        monitor::Entity::delete_many()
            .exec(&state.db)
            .await
            .unwrap();
        customer::Entity::delete_by_id(customer_id)
            .exec(&state.db)
            .await
            .unwrap();
        assert_eq!(
            told(&state).await,
            kinds.map(|k| (k, "배포 자동화 · 요약 시험".to_string()))
        );
    }

    #[rstest]
    #[case::no_name("  ", None, 422)]
    #[case::yesterday("키", Some("2020-01-01"), 422)]
    #[case::no_day("키", Some("2027-13-01"), 422)]
    #[tokio::test]
    async fn refuses(#[case] name: &str, #[case] expires_on: Option<&str>, #[case] status: u16) {
        let (state, customer_id) = start().await;
        let refused = issued(&state, customer_id, name, expires_on).await;
        assert_eq!(refused.unwrap_err().status, status);
        let nobody = issued(&state, 99, "키", None).await;
        assert_eq!(nobody.unwrap_err().status, 404);
        assert_eq!(told(&state).await, []);
    }

    #[tokio::test]
    async fn an_expired_one_can_only_be_deleted() {
        let (state, customer_id) = start().await;
        let zone = zone_of(&state.db, customer_id).await.unwrap();
        let today = Utc::now().with_timezone(&zone).date_naive();
        let Json(new) = issued(&state, customer_id, "키", Some(&today.to_string()))
            .await
            .unwrap();
        // It works until the end of today.
        assert_eq!(new.item.expires_on, Some(today.to_string()));
        assert_eq!(
            (new.item.days_left, new.item.state),
            (Some(0), KeyState::On)
        );

        let mut am = find(&state.db, new.item.id)
            .await
            .unwrap()
            .into_active_model();
        am.expires_at = Set(Some(
            (Utc::now() - chrono::Duration::days(2)).fixed_offset(),
        ));
        am.update(&state.db).await.unwrap();
        for on in [true, false] {
            let refused = turned(&state, new.item.id, on).await.unwrap_err();
            assert_eq!((refused.status, refused.code.as_str()), (409, "expired"));
        }
        let Json(all) = list(
            State(state.clone()),
            Query(ApiKeysQuery { customer_id: None }),
        )
        .await
        .unwrap();
        assert_eq!(
            (all[0].days_left, all[0].state),
            (Some(-2), KeyState::Expired)
        );
        let _ = deleted(&state, new.item.id).await.unwrap();
    }

    #[tokio::test]
    async fn the_dashboard_tells_of_the_ones_that_soon_expire() {
        let (state, customer_id) = start().await;
        let soon = || async { super::super::system::keys_warning(&state).await.unwrap() };
        let zone = zone_of(&state.db, customer_id).await.unwrap();
        let today = Utc::now().with_timezone(&zone).date_naive();
        let mut ids = Vec::new();
        for (name, days) in [("여드레", 8), ("이레", 7), ("내일", 1), ("꺼 둘 키", 0)] {
            let day = (today + chrono::Duration::days(days)).to_string();
            let Json(new) = issued(&state, customer_id, name, Some(&day)).await.unwrap();
            ids.push(new.item.id);
        }
        let _ = issued(&state, customer_id, "만료 없음", None)
            .await
            .unwrap();
        let _ = turned(&state, ids[3], false).await.unwrap();
        let told = soon().await.unwrap();
        assert_eq!((told.count, told.days_left), (2, 1));
        assert_eq!(
            (told.name.as_str(), told.customer_name.as_str()),
            ("내일", "요약 시험")
        );
        assert_eq!(told.customer_ids, [customer_id]);
        for id in &ids[1..3] {
            let _ = turned(&state, *id, false).await.unwrap();
        }
        assert!(soon().await.is_none());
    }

    #[tokio::test]
    async fn the_list_is_of_one_customer_or_all() {
        let (state, customer_id) = start().await;
        let other = customer::ActiveModel {
            name: Set("다른 고객".to_string()),
            is_default: Set(false),
            created_at: Set(Utc::now().fixed_offset()),
            ..Default::default()
        }
        .insert(&state.db)
        .await
        .unwrap();
        for (id, name) in [(customer_id, "가"), (other.id, "나"), (customer_id, "다")] {
            let _ = issued(&state, id, name, None).await.unwrap();
        }
        let names = |q| {
            let state = state.clone();
            async move {
                let Json(items) = list(State(state), Query(ApiKeysQuery { customer_id: q }))
                    .await
                    .unwrap();
                items.into_iter().map(|k| k.name).collect::<Vec<_>>()
            }
        };
        assert_eq!(names(None).await, ["다", "나", "가"]);
        assert_eq!(names(Some(customer_id)).await, ["다", "가"]);
    }
}
