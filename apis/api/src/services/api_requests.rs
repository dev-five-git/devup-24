//! 요청 고유값 (FR-039): what a key sent with an Idempotency-Key is done once within 24 hours. The
//! same again gets the answer of the first; the same name for something else is refused.

use chrono::{DateTime, Duration, Utc};
use sea_orm::sea_query::OnConflict;
use sea_orm::{
    ActiveModelTrait, ColumnTrait, ConnectionTrait, DbErr, EntityTrait, QueryFilter, Set,
};
use vespera::axum::http::HeaderValue;

use crate::models::api_request;
use crate::services::secrets::{self, Secret};

pub const KEPT_HOURS: i64 = 24;
/// One still open after this was cut off, by the server being stopped: it may be sent again.
const GIVEN_UP_MINUTES: i64 = 5;

/// 1 to 100 visible letters.
pub fn valid(given: &HeaderValue) -> Option<String> {
    given
        .to_str()
        .ok()
        .map(str::trim)
        .filter(|v| (1..=100).contains(&v.len()) && v.bytes().all(|b| b.is_ascii_graphic()))
        .map(str::to_string)
}

#[derive(Debug, PartialEq, Eq)]
pub enum Before {
    /// Not sent before; kept open from now, until end().
    New,
    Answered(u16, String),
    Going,
    /// Sent before with something else.
    Another,
}

pub async fn begin<C: ConnectionTrait>(
    db: &C,
    api_key_id: i32,
    name: &str,
    digest: &str,
    now: DateTime<Utc>,
) -> Result<Before, DbErr> {
    let old = (now - Duration::hours(KEPT_HOURS)).fixed_offset();
    let cut_off = (now - Duration::minutes(GIVEN_UP_MINUTES)).fixed_offset();
    api_request::Entity::delete_many()
        .filter(api_request::Column::ApiKeyId.eq(api_key_id))
        .filter(api_request::Column::RequestKey.eq(name))
        .filter(
            sea_orm::Condition::any()
                .add(api_request::Column::CreatedAt.lt(old))
                .add(
                    sea_orm::Condition::all()
                        .add(api_request::Column::Status.is_null())
                        .add(api_request::Column::CreatedAt.lt(cut_off)),
                ),
        )
        .exec(db)
        .await?;
    // Put in by one of two that come at once; the other finds it.
    let put = api_request::Entity::insert(api_request::ActiveModel {
        api_key_id: Set(api_key_id),
        request_key: Set(name.to_string()),
        digest: Set(digest.to_string()),
        status: Set(None),
        answer: Set(None),
        created_at: Set(now.fixed_offset()),
    })
    .on_conflict(
        OnConflict::columns([
            api_request::Column::ApiKeyId,
            api_request::Column::RequestKey,
        ])
        .do_nothing()
        .to_owned(),
    )
    .exec_without_returning(db)
    .await;
    match put {
        Ok(rows) if rows > 0 => return Ok(Before::New),
        Ok(_) | Err(DbErr::RecordNotInserted) => {}
        Err(e) => return Err(e),
    }
    let Some(row) = api_request::Entity::find_by_id((api_key_id, name.to_string()))
        .one(db)
        .await?
    else {
        // The first one failed and was taken back in between.
        return Ok(Before::Going);
    };
    if row.digest != digest {
        return Ok(Before::Another);
    }
    let answer = row
        .answer
        .and_then(|sealed| secrets::open(Secret::ApiAnswer, &sealed).ok());
    Ok(
        match (row.status.and_then(|s| u16::try_from(s).ok()), answer) {
            (Some(status), Some(answer)) => Before::Answered(status, answer),
            _ => Before::Going,
        },
    )
}

/// Only what was done is kept: once what it was refused for is put right, the same may be sent again.
pub async fn end<C: ConnectionTrait>(
    db: &C,
    api_key_id: i32,
    name: &str,
    status: u16,
    answer: &str,
) -> Result<(), DbErr> {
    let id = (api_key_id, name.to_string());
    if status >= 400 {
        api_request::Entity::delete_by_id(id).exec(db).await?;
        return Ok(());
    }
    api_request::ActiveModel {
        api_key_id: Set(id.0),
        request_key: Set(id.1),
        status: Set(Some(i32::from(status))),
        answer: Set(Some(secrets::seal(Secret::ApiAnswer, answer))),
        ..Default::default()
    }
    .update(db)
    .await?;
    Ok(())
}

pub async fn prune<C: ConnectionTrait>(db: &C, now: DateTime<Utc>) -> Result<(), DbErr> {
    api_request::Entity::delete_many()
        .filter(
            api_request::Column::CreatedAt.lt((now - Duration::hours(KEPT_HOURS)).fixed_offset()),
        )
        .exec(db)
        .await?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::api_key::{self, ApiKeyRole};
    use crate::services::summaries::testing;
    use rstest::rstest;
    use sea_orm::DatabaseConnection;

    async fn key(db: &DatabaseConnection) -> i32 {
        let customer_id = testing::monitor(db).await.customer_id;
        api_key::ActiveModel {
            customer_id: Set(customer_id),
            name: Set("키".to_string()),
            key_hash: Set("hash".to_string()),
            starts_with: Set("d24_7Fa2".to_string()),
            role: Set(ApiKeyRole::Edit),
            created_at: Set(Utc::now().fixed_offset()),
            ..Default::default()
        }
        .insert(db)
        .await
        .unwrap()
        .id
    }

    #[rstest]
    #[case::uuid("6f1c-22", true)]
    #[case::empty(" ", false)]
    #[case::a_blank_inside("a b", false)]
    #[case::too_long(&"a".repeat(101), false)]
    fn a_name_is_visible_letters(#[case] given: &str, #[case] fine: bool) {
        assert_eq!(
            valid(&HeaderValue::from_str(given).unwrap()).is_some(),
            fine
        );
    }

    #[tokio::test]
    async fn the_same_is_done_once_and_another_is_refused() {
        let db = testing::db().await;
        let key = key(&db).await;
        let now = Utc::now();
        let begin = async |digest: &str, at| begin(&db, key, "a-1", digest, at).await.unwrap();
        assert_eq!(begin("one", now).await, Before::New);
        assert_eq!(begin("one", now).await, Before::Going);
        end(&db, key, "a-1", 200, "{\"id\":7}").await.unwrap();
        let answered = Before::Answered(200, "{\"id\":7}".to_string());
        assert_eq!(begin("one", now).await, answered);
        assert_eq!(begin("two", now).await, Before::Another);
        // Not readable in the database.
        let row = api_request::Entity::find().one(&db).await.unwrap().unwrap();
        assert!(secrets::is_sealed(&row.answer.unwrap()));

        let next_day = now + Duration::hours(KEPT_HOURS) + Duration::seconds(1);
        assert_eq!(begin("two", next_day).await, Before::New);
        prune(
            &db,
            next_day + Duration::hours(KEPT_HOURS) + Duration::seconds(1),
        )
        .await
        .unwrap();
        let left = api_request::Entity::find().all(&db).await.unwrap();
        assert!(left.is_empty());
    }

    #[tokio::test]
    async fn one_that_failed_or_was_cut_off_may_be_sent_again() {
        let db = testing::db().await;
        let key = key(&db).await;
        let now = Utc::now();
        let begin = async |at| begin(&db, key, "a-1", "one", at).await.unwrap();
        assert_eq!(begin(now).await, Before::New);
        end(&db, key, "a-1", 422, "{}").await.unwrap();
        assert_eq!(begin(now).await, Before::New);
        assert_eq!(begin(now + Duration::minutes(4)).await, Before::Going);
        assert_eq!(begin(now + Duration::minutes(6)).await, Before::New);
    }
}
