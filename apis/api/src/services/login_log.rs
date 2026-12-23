//! 로그인 기록 (FR-006): sign-ins, wrong tries, locks and account changes, kept for 90 days.

use chrono::{DateTime, Duration, Utc};
use sea_orm::{
    ActiveModelTrait, ColumnTrait, ConnectionTrait, DbErr, EntityTrait, QueryFilter, Set,
};
use vespera::axum::http::HeaderMap;

use crate::models::api_key_event::{self, ApiKeyEventKind};
use crate::models::config_event::{self, ConfigEventKind};
use crate::models::login_event::{self, LoginEventKind};

pub const KEPT_DAYS: i64 = 90;
/// Who is asking, as the screens' server saw the connection (apps/front/src/lib/visitor.ts).
const VISITOR_HEADER: &str = "x-devup24-visitor";
/// Comes with it when many people may be behind that address: a proxy without X-Forwarded-For, or
/// Docker handing everyone over from one inner address.
const SHARED_HEADER: &str = "x-devup24-visitor-shared";

/// Where the request came from; None when the screens' server could not tell.
pub fn address(headers: &HeaderMap) -> Option<String> {
    headers
        .get(VISITOR_HEADER)
        .and_then(|v| v.to_str().ok())
        .map(str::trim)
        .filter(|a| {
            (1..=64).contains(&a.len())
                && a.bytes()
                    .all(|b| b.is_ascii_hexdigit() || matches!(b, b'.' | b':' | b'/'))
        })
        .map(str::to_string)
}

/// The address when it stands for one visitor. None: they cannot be told apart, and blocking it
/// would keep every admin out (FR-006).
pub fn one_visitor(headers: &HeaderMap) -> Option<String> {
    address(headers).filter(|_| !headers.contains_key(SHARED_HEADER))
}

/// 접속 주소는 뒤 두 자리를 가립니다: "211.45.xx.xx"; the /64 of an IPv6 one "2001:db8:xx:xx".
pub fn masked(address: &str) -> String {
    let bare = address.split("::").next().unwrap_or_default();
    let sep = if address.contains(':') { ':' } else { '.' };
    let parts: Vec<&str> = bare.split(sep).collect();
    let shown = parts.len().saturating_sub(2);
    parts
        .iter()
        .enumerate()
        .map(|(i, part)| if i < shown { *part } else { "xx" })
        .collect::<Vec<_>>()
        .join(&sep.to_string())
}

pub async fn record<C: ConnectionTrait>(
    db: &C,
    admin_id: i32,
    kind: LoginEventKind,
    address: Option<String>,
    note: Option<String>,
) -> Result<(), DbErr> {
    login_event::ActiveModel {
        admin_user_id: Set(admin_id),
        kind: Set(kind),
        note: Set(note),
        address: Set(address),
        occurred_at: Set(Utc::now().fixed_offset()),
        ..Default::default()
    }
    .insert(db)
    .await?;
    Ok(())
}

/// What was done with an API 키, or what one was refused (FR-040). It is of no admin: all see it.
pub async fn record_key<C: ConnectionTrait>(
    db: &C,
    kind: ApiKeyEventKind,
    address: Option<String>,
    note: String,
) -> Result<(), DbErr> {
    api_key_event::ActiveModel {
        kind: Set(kind),
        note: Set(note),
        address: Set(address),
        occurred_at: Set(Utc::now().fixed_offset()),
        ..Default::default()
    }
    .insert(db)
    .await?;
    Ok(())
}

/// A 설정 파일 that went out with its secrets, or came in (FR-042). It is of no admin either.
pub async fn record_config<C: ConnectionTrait>(
    db: &C,
    kind: ConfigEventKind,
    address: Option<String>,
    note: String,
) -> Result<(), DbErr> {
    config_event::ActiveModel {
        kind: Set(kind),
        note: Set(note),
        address: Set(address),
        occurred_at: Set(Utc::now().fixed_offset()),
        ..Default::default()
    }
    .insert(db)
    .await?;
    Ok(())
}

pub async fn prune<C: ConnectionTrait>(db: &C, now: DateTime<Utc>) -> Result<(), DbErr> {
    let old = (now - Duration::days(KEPT_DAYS)).fixed_offset();
    login_event::Entity::delete_many()
        .filter(login_event::Column::OccurredAt.lt(old))
        .exec(db)
        .await?;
    api_key_event::Entity::delete_many()
        .filter(api_key_event::Column::OccurredAt.lt(old))
        .exec(db)
        .await?;
    config_event::Entity::delete_many()
        .filter(config_event::Column::OccurredAt.lt(old))
        .exec(db)
        .await?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use rstest::rstest;
    use vespera::axum::http::HeaderValue;

    #[rstest]
    #[case("211.45.12.7", "211.45.xx.xx")]
    #[case("2001:db8:1:2::/64", "2001:db8:xx:xx")]
    #[case("0:0:0:0::/64", "0:0:xx:xx")]
    fn the_last_two_parts_are_hidden(#[case] address: &str, #[case] shown: &str) {
        assert_eq!(masked(address), shown);
    }

    #[rstest]
    #[case::v4(Some("211.45.12.7"), Some("211.45.12.7"))]
    #[case::v6(Some("2001:db8:1:2::/64"), Some("2001:db8:1:2::/64"))]
    #[case::made_up(Some("<script>"), None)]
    #[case::empty(Some(" "), None)]
    #[case::none(None, None)]
    fn addresses_come_from_the_screens_server(
        #[case] sent: Option<&'static str>,
        #[case] kept: Option<&str>,
    ) {
        let mut headers = HeaderMap::new();
        if let Some(sent) = sent {
            headers.insert(VISITOR_HEADER, HeaderValue::from_static(sent));
        }
        assert_eq!(address(&headers).as_deref(), kept);
        assert_eq!(one_visitor(&headers).as_deref(), kept);
        // Still written to 로그인 기록, but not one visitor.
        headers.insert(SHARED_HEADER, HeaderValue::from_static("1"));
        assert_eq!(address(&headers).as_deref(), kept);
        assert_eq!(one_visitor(&headers), None);
    }
}
