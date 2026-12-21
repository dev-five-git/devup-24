//! Pure decision logic of the monitoring engine. No I/O, fully unit-tested.
//!
//! Status rules (wireframe SCR-03 화면 설명 6, SCR-05-2 확인 방법):
//! - A failure below failure_threshold keeps the monitor in "확인 중" (pending)
//!   and sends no alert.
//! - Reaching failure_threshold consecutive failures marks it down and alerts once.
//! - While down, recovery_threshold consecutive successes are needed to recover.

use chrono::{DateTime, Duration, Utc};

use crate::models::monitor::MonitorStatus;

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Transition {
    None,
    WentDown,
    Recovered,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Next {
    pub status: MonitorStatus,
    pub consecutive_failures: i32,
    pub consecutive_successes: i32,
    pub transition: Transition,
}

/// While this server's own connection is suspected (감시 서버 인터넷 이상), a monitor that
/// would go down stays 확인 중 and raises nothing; it goes down at its next failure after.
pub fn held_by_probe(next: Next) -> Next {
    if next.transition == Transition::WentDown {
        Next {
            status: MonitorStatus::Pending,
            transition: Transition::None,
            ..next
        }
    } else {
        next
    }
}

pub fn next_state(
    status: &MonitorStatus,
    consecutive_failures: i32,
    consecutive_successes: i32,
    ok: bool,
    failure_threshold: i32,
    recovery_threshold: i32,
) -> Next {
    let failure_threshold = failure_threshold.max(1);
    let recovery_threshold = recovery_threshold.max(1);

    if *status == MonitorStatus::Paused {
        return Next {
            status: MonitorStatus::Paused,
            consecutive_failures,
            consecutive_successes,
            transition: Transition::None,
        };
    }

    if ok {
        let successes = consecutive_successes.saturating_add(1);
        let (status, transition) = match status {
            MonitorStatus::Down if successes >= recovery_threshold => {
                (MonitorStatus::Up, Transition::Recovered)
            }
            MonitorStatus::Down => (MonitorStatus::Down, Transition::None),
            MonitorStatus::Maintenance => (MonitorStatus::Maintenance, Transition::None),
            _ => (MonitorStatus::Up, Transition::None),
        };
        Next {
            status,
            consecutive_failures: 0,
            consecutive_successes: successes,
            transition,
        }
    } else {
        let failures = consecutive_failures.saturating_add(1);
        let (status, transition) = match status {
            MonitorStatus::Down => (MonitorStatus::Down, Transition::None),
            MonitorStatus::Maintenance => (MonitorStatus::Maintenance, Transition::None),
            _ if failures >= failure_threshold => (MonitorStatus::Down, Transition::WentDown),
            _ => (MonitorStatus::Pending, Transition::None),
        };
        Next {
            status,
            consecutive_failures: failures,
            consecutive_successes: 0,
            transition,
        }
    }
}

/// Repeat the down alert every renotify_minutes while the incident stays open.
pub fn renotify_due(
    last_notified_at: Option<DateTime<Utc>>,
    now: DateTime<Utc>,
    renotify_minutes: Option<i32>,
) -> bool {
    match (last_notified_at, renotify_minutes) {
        (Some(last), Some(minutes)) if minutes > 0 => {
            now - last >= Duration::minutes(i64::from(minutes))
        }
        _ => false,
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum CertAlert {
    /// Nothing to send and nothing to store.
    None,
    /// Send an alert and remember days as the threshold already alerted.
    Alert { days: i32, days_left: i64 },
    /// The certificate was renewed beyond every threshold: forget the alerted state.
    Reset,
}

/// Decide whether a certificate-expiry alert is due.
///
/// alert_days are thresholds such as [30, 14, 7]. Each threshold alerts once per
/// certificate; a smaller threshold alerts again as expiry gets closer.
pub fn cert_alert(
    expires_at: DateTime<Utc>,
    now: DateTime<Utc>,
    alert_days: &[i32],
    already_alerted: Option<i32>,
) -> CertAlert {
    let days_left = (expires_at - now).num_days();
    let crossed = alert_days
        .iter()
        .copied()
        .filter(|d| *d > 0 && days_left <= i64::from(*d))
        .min();
    match (crossed, already_alerted) {
        (Some(days), Some(prev)) if days >= prev => CertAlert::None,
        (Some(days), _) => CertAlert::Alert { days, days_left },
        (None, Some(_)) => CertAlert::Reset,
        (None, None) => CertAlert::None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::TimeZone;

    fn t(h: u32, m: u32) -> DateTime<Utc> {
        Utc.with_ymd_and_hms(2026, 12, 21, h, m, 0).unwrap()
    }

    #[test]
    fn first_success_from_pending_is_up_without_alert() {
        let n = next_state(&MonitorStatus::Pending, 0, 0, true, 3, 2);
        assert_eq!(n.status, MonitorStatus::Up);
        assert_eq!(n.transition, Transition::None);
        assert_eq!((n.consecutive_failures, n.consecutive_successes), (0, 1));
    }

    #[test]
    fn failures_below_threshold_are_pending_and_silent() {
        let n1 = next_state(&MonitorStatus::Up, 0, 5, false, 3, 2);
        assert_eq!(n1.status, MonitorStatus::Pending);
        assert_eq!(n1.transition, Transition::None);
        let n2 = next_state(&n1.status, n1.consecutive_failures, 0, false, 3, 2);
        assert_eq!(n2.status, MonitorStatus::Pending);
        assert_eq!(n2.consecutive_failures, 2);
    }

    #[test]
    fn reaching_threshold_goes_down_once() {
        let n = next_state(&MonitorStatus::Pending, 2, 0, false, 3, 2);
        assert_eq!(n.status, MonitorStatus::Down);
        assert_eq!(n.transition, Transition::WentDown);
        let again = next_state(&n.status, n.consecutive_failures, 0, false, 3, 2);
        assert_eq!(again.status, MonitorStatus::Down);
        assert_eq!(again.transition, Transition::None);
    }

    #[test]
    fn threshold_of_one_alerts_on_first_failure() {
        let n = next_state(&MonitorStatus::Up, 0, 0, false, 1, 1);
        assert_eq!(n.transition, Transition::WentDown);
    }

    #[test]
    fn non_positive_thresholds_are_treated_as_one() {
        let n = next_state(&MonitorStatus::Up, 0, 0, false, 0, 0);
        assert_eq!(n.transition, Transition::WentDown);
        let r = next_state(&MonitorStatus::Down, 4, 0, true, 0, -1);
        assert_eq!(r.transition, Transition::Recovered);
    }

    #[test]
    fn recovery_needs_consecutive_successes() {
        let s1 = next_state(&MonitorStatus::Down, 4, 0, true, 3, 2);
        assert_eq!(s1.status, MonitorStatus::Down);
        assert_eq!(s1.transition, Transition::None);
        let s2 = next_state(&s1.status, 0, s1.consecutive_successes, true, 3, 2);
        assert_eq!(s2.status, MonitorStatus::Up);
        assert_eq!(s2.transition, Transition::Recovered);
    }

    #[test]
    fn a_failure_during_recovery_resets_the_success_streak() {
        let s1 = next_state(&MonitorStatus::Down, 4, 0, true, 3, 2);
        let f = next_state(&s1.status, 0, s1.consecutive_successes, false, 3, 2);
        assert_eq!(f.status, MonitorStatus::Down);
        assert_eq!(f.consecutive_successes, 0);
        let s2 = next_state(&f.status, f.consecutive_failures, 0, true, 3, 2);
        assert_eq!(s2.status, MonitorStatus::Down);
    }

    #[test]
    fn a_suspected_server_outage_holds_monitors_in_pending() {
        let down = next_state(&MonitorStatus::Pending, 2, 0, false, 3, 2);
        assert_eq!(down.transition, Transition::WentDown);
        let held = held_by_probe(down);
        assert_eq!(held.status, MonitorStatus::Pending);
        assert_eq!(held.transition, Transition::None);
        assert_eq!(held.consecutive_failures, 3);
        // The next failure after the warning ends goes down as usual.
        let after = next_state(&held.status, held.consecutive_failures, 0, false, 3, 2);
        assert_eq!(after.transition, Transition::WentDown);
        // Recoveries and other steps pass through.
        let up = next_state(&MonitorStatus::Down, 0, 1, true, 3, 2);
        assert_eq!(held_by_probe(up.clone()), up);
    }

    #[test]
    fn paused_and_maintenance_never_alert() {
        let p = next_state(&MonitorStatus::Paused, 0, 0, false, 1, 1);
        assert_eq!(p.status, MonitorStatus::Paused);
        assert_eq!(p.transition, Transition::None);
        let m = next_state(&MonitorStatus::Maintenance, 9, 0, false, 1, 1);
        assert_eq!(m.status, MonitorStatus::Maintenance);
        assert_eq!(m.transition, Transition::None);
    }

    #[test]
    fn renotify_respects_interval_and_off_setting() {
        assert!(!renotify_due(Some(t(10, 0)), t(10, 29), Some(30)));
        assert!(renotify_due(Some(t(10, 0)), t(10, 30), Some(30)));
        assert!(!renotify_due(Some(t(10, 0)), t(23, 0), None));
        assert!(!renotify_due(None, t(23, 0), Some(10)));
        assert!(!renotify_due(Some(t(10, 0)), t(23, 0), Some(0)));
    }

    #[test]
    fn cert_alert_fires_once_per_threshold() {
        let now = t(0, 0);
        let days = [30, 14, 7];
        let exp = now + Duration::days(20);
        assert_eq!(
            cert_alert(exp, now, &days, None),
            CertAlert::Alert {
                days: 30,
                days_left: 20
            }
        );
        assert_eq!(cert_alert(exp, now, &days, Some(30)), CertAlert::None);
        let closer = now + Duration::days(10);
        assert_eq!(
            cert_alert(closer, now, &days, Some(30)),
            CertAlert::Alert {
                days: 14,
                days_left: 10
            }
        );
        assert_eq!(cert_alert(closer, now, &days, Some(14)), CertAlert::None);
    }

    #[test]
    fn renewed_certificate_resets_alert_state() {
        let now = t(0, 0);
        let renewed = now + Duration::days(89);
        assert_eq!(
            cert_alert(renewed, now, &[30, 14, 7], Some(7)),
            CertAlert::Reset
        );
        assert_eq!(
            cert_alert(renewed, now, &[30, 14, 7], None),
            CertAlert::None
        );
    }

    #[test]
    fn expired_certificate_uses_smallest_threshold() {
        let now = t(0, 0);
        let expired = now - Duration::days(1);
        assert_eq!(
            cert_alert(expired, now, &[30, 14, 7], None),
            CertAlert::Alert {
                days: 7,
                days_left: -1
            }
        );
    }
}
