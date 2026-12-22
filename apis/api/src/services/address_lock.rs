//! Wrong passwords counted per address: sign-ins (FR-006), where the lock of an account does not
//! stop someone who goes on with another username, and 비공개 상태 페이지 (FR-036).

use std::collections::HashMap;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

pub const MAX_WRONG: usize = 20;
pub const BLOCK_MINUTES: u64 = 10;
const WINDOW: Duration = Duration::from_secs(BLOCK_MINUTES * 60);

/// `max` wrong ones within `window` block for as long again.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Limit {
    pub max: usize,
    pub window: Duration,
}

/// Sign-ins from one address (FR-006).
pub const SIGN_IN: Limit = Limit {
    max: MAX_WRONG,
    window: WINDOW,
};
/// Addresses or usernames kept at once, so many of them cannot fill the memory.
pub const MAX_KEPT: usize = 10_000;

struct Tries {
    /// The wrong ones within the window, oldest first.
    wrong: Vec<Instant>,
    last: Instant,
    blocked_until: Option<Instant>,
}

/// Counted in this process: a restart starts over, as the request limit of the screens does.
#[derive(Clone, Default)]
pub struct AddressLock(Arc<Mutex<HashMap<String, Tries>>>);

impl AddressLock {
    fn all(&self) -> MutexGuard<'_, HashMap<String, Tries>> {
        self.0.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// Seconds until the address may sign in again. None: it may.
    pub fn blocked(&self, address: &str, now: Instant) -> Option<i64> {
        let left = self
            .all()
            .get(address)?
            .blocked_until?
            .saturating_duration_since(now);
        (!left.is_zero()).then(|| left.as_millis().div_ceil(1000) as i64)
    }

    /// One more wrong try. true: that was one too many, and the address is blocked from now.
    pub fn wrong(&self, address: &str, limit: Limit, now: Instant) -> bool {
        let mut all = self.all();
        if !all.contains_key(address) {
            make_room(&mut all, now, WINDOW, |t| t.last);
        }
        let tries = all.entry(address.to_string()).or_insert_with(|| Tries {
            wrong: Vec::new(),
            last: now,
            blocked_until: None,
        });
        tries.last = now;
        tries
            .wrong
            .retain(|at| now.saturating_duration_since(*at) < limit.window);
        tries.wrong.push(now);
        if tries.wrong.len() < limit.max {
            return false;
        }
        tries.wrong.clear();
        tries.blocked_until = Some(now + limit.window);
        true
    }
}

/// Full: those quiet for that long go, and if none were, the one quiet the longest.
pub fn make_room<T>(
    all: &mut HashMap<String, T>,
    now: Instant,
    quiet: Duration,
    last: impl Fn(&T) -> Instant,
) {
    if all.len() < MAX_KEPT {
        return;
    }
    all.retain(|_, t| now.saturating_duration_since(last(t)) < quiet);
    if all.len() < MAX_KEPT {
        return;
    }
    let oldest = all
        .iter()
        .min_by_key(|(_, t)| last(t))
        .map(|(name, _)| name.clone());
    if let Some(oldest) = oldest {
        all.remove(&oldest);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use rstest::rstest;

    const HERE: &str = "211.45.12.7";

    /// `wrong` tries, one every `apart` seconds. Whether the last one blocked, and when it was.
    fn tried(lock: &AddressLock, wrong: u64, apart: u64) -> (bool, Instant) {
        let start = Instant::now();
        (0..wrong).fold((false, start), |_, i| {
            let at = start + Duration::from_secs(i * apart);
            (lock.wrong(HERE, SIGN_IN, at), at)
        })
    }

    #[rstest]
    #[case::nineteen(19, 1, false)]
    #[case::twenty(20, 1, true)]
    #[case::twenty_just_inside(20, 31, true)]
    #[case::twenty_over_a_longer_time(20, 32, false)]
    #[case::slow_for_hours(400, 32, false)]
    fn twenty_within_ten_minutes_block(
        #[case] wrong: u64,
        #[case] apart: u64,
        #[case] blocked: bool,
    ) {
        let lock = AddressLock::default();
        let (last, at) = tried(&lock, wrong, apart);
        assert_eq!(last, blocked);
        assert_eq!(lock.blocked(HERE, at).is_some(), blocked);
        assert_eq!(lock.blocked("211.45.12.8", at), None);
    }

    #[rstest]
    #[case::at_once(0, Some(600))]
    #[case::half_a_second_left(599_500, Some(1))]
    #[case::over(600_000, None)]
    fn the_block_lasts_ten_minutes(#[case] after_ms: u64, #[case] left: Option<i64>) {
        let lock = AddressLock::default();
        let (_, at) = tried(&lock, 20, 1);
        let now = at + Duration::from_millis(after_ms);
        assert_eq!(lock.blocked(HERE, now), left);
        // Counted from the start again.
        assert!(!lock.wrong(HERE, SIGN_IN, now));
    }

    #[rstest]
    #[case::all_recent(1, MAX_KEPT)]
    #[case::all_quiet(600, 1)]
    fn a_full_list_makes_room(#[case] later: u64, #[case] kept: usize) {
        let lock = AddressLock::default();
        let start = Instant::now();
        lock.wrong(HERE, SIGN_IN, start);
        let next = start + Duration::from_millis(1);
        for i in 1..MAX_KEPT {
            lock.wrong(&i.to_string(), SIGN_IN, next);
        }
        lock.wrong("new", SIGN_IN, next + Duration::from_secs(later));
        let all = lock.all();
        assert_eq!(all.len(), kept);
        assert!(all.contains_key("new") && !all.contains_key(HERE));
    }
}
