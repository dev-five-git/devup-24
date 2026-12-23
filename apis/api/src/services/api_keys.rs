//! API 키 (FR-040): one customer and one role each. The key itself is told once, when it is issued;
//! what is kept is its SHA-256 and the eight letters the list shows.

use std::collections::hash_map::Entry;
use std::collections::{HashMap, VecDeque};
use std::sync::{Arc, Mutex, PoisonError};
use std::time::{Duration as StdDuration, Instant};

use chrono::{DateTime, Duration, NaiveDate, NaiveTime, Utc};
use chrono_tz::Tz;
use sea_orm::{ColumnTrait, ConnectionTrait, DbErr, EntityTrait, QueryFilter, Set};
use serde::Serialize;
use vespera::Schema;

use crate::auth::sha256_hex;
use crate::models::api_key;
use crate::services::recurrence;

pub const PREFIX: &str = "d24_";
/// 만료 7일 전부터 관리 화면에 안내한다 (FR-040).
pub const WARNED_DAYS: i64 = 7;
/// After the prefix: 190 bits, so a plain SHA-256 is enough to keep it by.
const LETTERS: usize = 32;
/// 앞 8자리, the prefix with it.
const SHOWN: usize = 8;
const ALPHABET: &[u8; 62] = b"0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

pub fn random_key() -> String {
    let mut key = PREFIX.to_string();
    while key.len() < PREFIX.len() + LETTERS {
        let mut byte = [0u8; 1];
        getrandom::fill(&mut byte).expect("OS random source available");
        // 248 is the last multiple of 62 in a byte: the rest would favour the first letters.
        if byte[0] < 248 {
            key.push(char::from(ALPHABET[usize::from(byte[0]) % ALPHABET.len()]));
        }
    }
    key
}

pub fn starts_with(key: &str) -> String {
    key.chars().take(SHOWN).collect()
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub enum KeyState {
    On,
    Off,
    /// 만료됨, also of one that was off before.
    Expired,
}

pub fn state(key: &api_key::Model, now: DateTime<Utc>) -> KeyState {
    if key
        .expires_at
        .is_some_and(|last| now >= last + Duration::seconds(1))
    {
        KeyState::Expired
    } else if key.turned_off_at.is_some() {
        KeyState::Off
    } else {
        KeyState::On
    }
}

/// 만료일은 그날이 끝날 때까지 (유진 12/22): its last second, on the clocks of the customer.
pub fn last_second(day: NaiveDate, zone: Tz) -> Option<DateTime<Utc>> {
    let next = day.succ_opt()?;
    Some(recurrence::instant(zone, next, NaiveTime::MIN) - Duration::seconds(1))
}

/// 0 on its last day.
pub fn days_left(last: DateTime<Utc>, zone: Tz, now: DateTime<Utc>) -> i64 {
    let day = |at: DateTime<Utc>| at.with_timezone(&zone).date_naive();
    (day(last) - day(now)).num_days()
}

/// 키마다 분당 120회 (FR-039).
pub const A_MINUTE: usize = 120;
const MINUTE: StdDuration = StdDuration::from_secs(60);
/// 권한 없음 of the same key and doing is told once an hour (유진 12/22).
const TOLD_EVERY: StdDuration = StdDuration::from_secs(3600);
/// 마지막 사용 is written at most this often.
const USED_EVERY_SECONDS: i64 = 60;

/// Counted in this process, as the requests of the screens are: a restart starts over.
#[derive(Clone, Default)]
pub struct KeyLimits {
    asked: Arc<Mutex<HashMap<i32, VecDeque<Instant>>>>,
    told: Arc<Mutex<HashMap<(i32, String), Instant>>>,
}

impl KeyLimits {
    /// One more request. Seconds to wait when it is one too many, which is then not counted.
    pub fn over_limit(&self, key: i32, now: Instant) -> Option<i64> {
        let mut all = self.asked.lock().unwrap_or_else(PoisonError::into_inner);
        let asked = all.entry(key).or_default();
        while asked
            .front()
            .is_some_and(|at| now.saturating_duration_since(*at) >= MINUTE)
        {
            asked.pop_front();
        }
        if let (true, Some(first)) = (asked.len() >= A_MINUTE, asked.front()) {
            let left = MINUTE.saturating_sub(now.saturating_duration_since(*first));
            return Some(left.as_millis().div_ceil(1000) as i64);
        }
        asked.push_back(now);
        None
    }

    /// Whether this 권한 없음 is to be written down.
    pub fn tells(&self, key: i32, what: &str, now: Instant) -> bool {
        let mut told = self.told.lock().unwrap_or_else(PoisonError::into_inner);
        told.retain(|_, at| now.saturating_duration_since(*at) < TOLD_EVERY);
        match told.entry((key, what.to_string())) {
            Entry::Occupied(_) => false,
            Entry::Vacant(free) => {
                free.insert(now);
                true
            }
        }
    }
}

pub async fn by_key<C: ConnectionTrait>(
    db: &C,
    key: &str,
) -> Result<Option<api_key::Model>, DbErr> {
    if !key.starts_with(PREFIX) {
        return Ok(None);
    }
    api_key::Entity::find()
        .filter(api_key::Column::KeyHash.eq(sha256_hex(key)))
        .one(db)
        .await
}

pub async fn used<C: ConnectionTrait>(
    db: &C,
    key: &api_key::Model,
    now: DateTime<Utc>,
) -> Result<(), DbErr> {
    if key
        .last_used_at
        .is_some_and(|at| (now - at.with_timezone(&Utc)).num_seconds() < USED_EVERY_SECONDS)
    {
        return Ok(());
    }
    api_key::Entity::update_many()
        .set(api_key::ActiveModel {
            last_used_at: Set(Some(now.fixed_offset())),
            ..Default::default()
        })
        .filter(api_key::Column::Id.eq(key.id))
        .exec(db)
        .await?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::api_key::ApiKeyRole;
    use chrono_tz::{America::New_York, Asia::Seoul};
    use rstest::rstest;
    use std::collections::HashSet;

    fn at(text: &str) -> DateTime<Utc> {
        text.parse().unwrap()
    }

    #[test]
    fn keys_are_random_letters_and_show_eight() {
        let keys: HashSet<String> = (0..50).map(|_| random_key()).collect();
        assert_eq!(keys.len(), 50);
        for key in keys {
            assert_eq!(key.len(), 36);
            assert!(
                key.strip_prefix(PREFIX)
                    .unwrap()
                    .bytes()
                    .all(|b| ALPHABET.contains(&b))
            );
            assert_eq!(starts_with(&key), key[..8]);
        }
    }

    #[test]
    fn a_key_asks_120_times_a_minute_and_each_has_its_own() {
        let limits = KeyLimits::default();
        let start = Instant::now();
        let after = |s: u64| start + StdDuration::from_secs(s);
        for i in 0..A_MINUTE as u64 {
            assert_eq!(limits.over_limit(1, after(i / 4)), None);
        }
        assert_eq!(limits.over_limit(1, after(30)), Some(30));
        assert_eq!(limits.over_limit(2, after(30)), None);
        assert_eq!(limits.over_limit(1, after(60)), None);
    }

    #[test]
    fn the_same_refusal_is_told_once_an_hour() {
        let limits = KeyLimits::default();
        let start = Instant::now();
        assert!(limits.tells(1, "감시 대상 만들기", start));
        assert!(!limits.tells(1, "감시 대상 만들기", start + StdDuration::from_secs(3599)));
        assert!(limits.tells(1, "감시 대상 지우기", start));
        assert!(limits.tells(2, "감시 대상 만들기", start));
        assert!(limits.tells(1, "감시 대상 만들기", start + StdDuration::from_secs(3600)));
    }

    #[rstest]
    #[case::on(None, false, KeyState::On)]
    #[case::off(None, true, KeyState::Off)]
    #[case::to_its_last_second(Some("2026-12-22T14:59:59Z"), false, KeyState::On)]
    #[case::over(Some("2026-12-22T14:59:58Z"), false, KeyState::Expired)]
    #[case::over_while_off(Some("2026-12-20T14:59:59Z"), true, KeyState::Expired)]
    fn an_expired_one_is_expired_even_when_off(
        #[case] expires: Option<&str>,
        #[case] off: bool,
        #[case] expected: KeyState,
    ) {
        let now = at("2026-12-22T14:59:59.900Z");
        let key = api_key::Model {
            id: 1,
            customer_id: 1,
            name: "배포 자동화".to_string(),
            key_hash: String::new(),
            starts_with: "d24_7Fa2".to_string(),
            role: ApiKeyRole::Read,
            expires_at: expires.map(|e| at(e).fixed_offset()),
            turned_off_at: off.then(|| now.fixed_offset()),
            last_used_at: None,
            created_at: now.fixed_offset(),
        };
        assert_eq!(state(&key, now), expected);
    }

    #[rstest]
    #[case::korea(Seoul, "2027-12-22", "2027-12-22T14:59:59Z")]
    #[case::new_york(New_York, "2027-07-01", "2027-07-02T03:59:59Z")]
    // The clocks go forward on this day: it is an hour shorter.
    #[case::short_day(New_York, "2027-03-14", "2027-03-15T03:59:59Z")]
    fn a_day_ends_on_the_clocks_of_the_customer(
        #[case] zone: Tz,
        #[case] day: &str,
        #[case] last: &str,
    ) {
        assert_eq!(last_second(day.parse().unwrap(), zone), Some(at(last)));
    }

    #[rstest]
    #[case::six_days("2026-12-22T01:00:00Z", 6)]
    #[case::tomorrow("2026-12-26T15:00:00Z", 1)]
    #[case::today("2026-12-27T15:00:00Z", 0)]
    fn days_are_counted_by_the_calendar(#[case] now: &str, #[case] left: i64) {
        // 12/28 in Seoul.
        assert_eq!(days_left(at("2026-12-28T14:59:59Z"), Seoul, at(now)), left);
    }
}
