//! Usernames nobody has, answered as an account would be: the tries left go down and the fifth
//! wrong one locks. Otherwise the answers would tell which usernames exist.

use std::collections::HashMap;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

use crate::auth::{LOCK_MINUTES, MAX_FAILED_ATTEMPTS};
use crate::services::address_lock::make_room;

const LOCK: Duration = Duration::from_secs(LOCK_MINUTES as u64 * 60);

struct Tries {
    failed: i32,
    last: Instant,
    locked_until: Option<Instant>,
}

/// Kept in this process only: people type passwords into the username field.
#[derive(Clone, Default)]
pub struct UnknownNames(Arc<Mutex<HashMap<String, Tries>>>);

impl UnknownNames {
    fn all(&self) -> MutexGuard<'_, HashMap<String, Tries>> {
        self.0.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// Seconds until the username would be taken again. None: it is not locked.
    pub fn locked(&self, username: &str, now: Instant) -> Option<i64> {
        let left = self
            .all()
            .get(username)?
            .locked_until?
            .saturating_duration_since(now);
        (!left.is_zero()).then_some(left.as_secs() as i64)
    }

    /// One more wrong try. How many are left; 0: locked from now on.
    pub fn wrong(&self, username: &str, now: Instant) -> i32 {
        let mut all = self.all();
        if !all.contains_key(username) {
            make_room(&mut all, now, LOCK, |t| t.last);
        }
        let tries = all.entry(username.to_string()).or_insert_with(|| Tries {
            failed: 0,
            last: now,
            locked_until: None,
        });
        tries.last = now;
        tries.failed += 1;
        let left = MAX_FAILED_ATTEMPTS - tries.failed;
        if left <= 0 {
            tries.failed = 0;
            tries.locked_until = Some(now + LOCK);
        }
        left.max(0)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::services::address_lock::MAX_KEPT;
    use rstest::rstest;

    #[test]
    fn the_fifth_wrong_try_locks_for_fifteen_minutes() {
        let names = UnknownNames::default();
        let now = Instant::now();
        let left: Vec<i32> = (0..5).map(|_| names.wrong("nobody", now)).collect();
        assert_eq!(left, [4, 3, 2, 1, 0]);
        assert_eq!(names.locked("nobody", now), Some(900));
        assert_eq!(names.locked("Nobody", now), None, "as usernames are");
        let after = now + LOCK;
        assert_eq!(names.locked("nobody", after), None);
        assert_eq!(names.wrong("nobody", after), 4);
    }

    #[rstest]
    #[case::all_recent(1, MAX_KEPT)]
    #[case::all_quiet(900, 1)]
    fn a_full_list_makes_room(#[case] later: u64, #[case] kept: usize) {
        let names = UnknownNames::default();
        let now = Instant::now();
        for i in 0..MAX_KEPT {
            names.wrong(&i.to_string(), now);
        }
        names.wrong("new", now + Duration::from_secs(later));
        let all = names.all();
        assert_eq!(all.len(), kept);
        assert!(all.contains_key("new"));
    }
}
