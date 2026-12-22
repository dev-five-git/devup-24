//! 감시 서버 인터넷 이상 (SCR-03-8, FR-020): when most external monitors start failing
//! together, the problem is probably this server's own connection, not the targets. Monitors
//! then stay 확인 중 without their own alerts and one warning goes out instead.
//!
//! Rules (명세 11:11591, 하린 2026-12-21): external = checked by this server (web, JSON, ping,
//! port, DNS), not paused or in maintenance, not on a private address; at least three of them;
//! 80% or more began failing within a minute of each other (plus each monitor's own interval,
//! the time it needs to notice). The warning ends when fewer than 80% are failing.

use std::net::{IpAddr, Ipv6Addr};

use chrono::{DateTime, Duration, Utc};

use crate::models::monitor::{self, MonitorKind, MonitorStatus};
use crate::services::headers;

pub const SHARE_PERCENT: usize = 80;
pub const MIN_TARGETS: usize = 3;
pub const WINDOW_SECS: i64 = 60;

/// One external monitor as the rule sees it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Target {
    pub id: i32,
    /// First failed check of the current failure streak; None while the last check passed.
    pub failing_since: Option<DateTime<Utc>>,
    pub interval: Duration,
}

/// The current suspected outage of this server's connection.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Outage {
    /// When the shared failure began (13:58 in "13:58부터 외부 대상 9개 중 8개가 함께 실패").
    pub since: DateTime<Utc>,
    pub failed: usize,
    pub total: usize,
}

/// Host part of a monitor target: URL host, "host:port", bare host or IP.
fn host_of(target: &str) -> String {
    let rest = target
        .split_once("://")
        .map_or(target, |(_, rest)| rest)
        .trim();
    let rest = rest.split(['/', '?', '#']).next().unwrap_or_default();
    let rest = rest.rsplit_once('@').map_or(rest, |(_, host)| host);
    if let Some(inner) = rest.strip_prefix('[') {
        return inner.split(']').next().unwrap_or_default().to_lowercase();
    }
    // A bare IPv6 address has several colons; "host:port" has one.
    if rest.matches(':').count() == 1 {
        return rest.split(':').next().unwrap_or_default().to_lowercase();
    }
    rest.to_lowercase()
}

/// 사설 주소: 10.x, 172.16~31.x, 192.168.x, 127.x, localhost (and IPv6 loopback / fc00::/7).
/// The office network keeps answering when the internet is gone, so these are not counted.
pub fn is_private_target(target: &str) -> bool {
    let host = host_of(target);
    let host = host.trim_end_matches('.');
    if host == "localhost" || host.ends_with(".localhost") {
        return true;
    }
    match host.parse::<IpAddr>() {
        Ok(IpAddr::V4(ip)) => ip.is_private() || ip.is_loopback(),
        Ok(IpAddr::V6(ip)) => ip == Ipv6Addr::LOCALHOST || (ip.segments()[0] & 0xfe00) == 0xfc00,
        Err(_) => false,
    }
}

/// Monitors this server checks itself over the internet.
pub fn is_external(m: &monitor::Model) -> bool {
    m.kind != MonitorKind::Heartbeat
        && m.status != MonitorStatus::Paused
        && m.status != MonitorStatus::Maintenance
        && !headers::stops_checks(m)
        && !m.target.as_deref().is_none_or(is_private_target)
}

/// Rule input for one monitor from its stored counters: the streak began
/// (consecutive_failures - 1) intervals before the last check.
pub fn target_of(m: &monitor::Model) -> Target {
    let interval = Duration::seconds(i64::from(m.interval_seconds.max(1)));
    let failing_since = match (m.consecutive_failures, m.last_checked_at) {
        (n, Some(at)) if n > 0 => Some(at.with_timezone(&Utc) - interval * (n - 1)),
        _ => None,
    };
    Target {
        id: m.id,
        failing_since,
        interval,
    }
}

fn reaches_share(count: usize, total: usize) -> bool {
    total >= MIN_TARGETS && count * 100 >= total * SHARE_PERCENT
}

/// A new outage: 80% or more of the targets began failing together — within a minute of the
/// earliest of them, each allowed its own interval to notice. An older, unrelated failure does
/// not join the group.
pub fn starts(targets: &[Target]) -> Option<Outage> {
    let total = targets.len();
    let starts: Vec<(DateTime<Utc>, Duration)> = targets
        .iter()
        .filter_map(|t| t.failing_since.map(|s| (s, t.interval)))
        .collect();
    if !reaches_share(starts.len(), total) {
        return None;
    }
    let (since, together) = starts
        .iter()
        .map(|(anchor, _)| {
            let together = starts
                .iter()
                .filter(|(s, interval)| {
                    *s >= *anchor && *s - *anchor <= Duration::seconds(WINDOW_SECS) + *interval
                })
                .count();
            (*anchor, together)
        })
        .max_by_key(|(anchor, together)| (*together, std::cmp::Reverse(*anchor)))?;
    reaches_share(together, total).then_some(Outage {
        since,
        failed: starts.len(),
        total,
    })
}

/// While an outage is on: it lasts as long as 80% or more are still failing.
pub fn continues(targets: &[Target], since: DateTime<Utc>) -> Option<Outage> {
    let total = targets.len();
    let failed = targets.iter().filter(|t| t.failing_since.is_some()).count();
    reaches_share(failed, total).then_some(Outage {
        since,
        failed,
        total,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::TimeZone;

    fn at(min: u32, sec: u32) -> DateTime<Utc> {
        Utc.with_ymd_and_hms(2026, 12, 21, 4, min, sec).unwrap()
    }

    fn t(id: i32, failing_since: Option<DateTime<Utc>>) -> Target {
        Target {
            id,
            failing_since,
            interval: Duration::seconds(60),
        }
    }

    #[test]
    fn private_addresses_follow_the_spec() {
        for private in [
            "10.0.0.12",
            "http://10.1.2.3:8080/health",
            "172.16.0.1",
            "https://172.31.255.254/",
            "192.168.0.10:22",
            "127.0.0.1",
            "http://localhost:3000",
            "api.localhost",
            "[::1]:8080",
            "fd00::1",
            "http://user@192.168.1.1/",
        ] {
            assert!(is_private_target(private), "{private}");
        }
        for public in [
            "172.15.0.1",
            "172.32.0.1",
            "https://api.golden5.kr/health",
            "mail.devfive.kr:587",
            "devfive.kr",
            "8.8.8.8",
            "2001:4860:4860::8888",
            "http://192.0.2.1/",
        ] {
            assert!(!is_private_target(public), "{public}");
        }
    }

    #[test]
    fn eight_of_nine_failing_within_a_minute_start_an_outage() {
        let mut targets: Vec<Target> = (1..=8).map(|i| t(i, Some(at(58, i as u32 * 5)))).collect();
        targets.push(t(9, None));
        let outage = starts(&targets).expect("outage");
        assert_eq!(outage.since, at(58, 5));
        assert_eq!((outage.failed, outage.total), (8, 9));
    }

    #[test]
    fn spread_out_failures_are_real_outages() {
        // Seven began together, one has been down since the morning: 7 of 9 is under 80%.
        let mut targets: Vec<Target> = (1..=7).map(|i| t(i, Some(at(58, 0)))).collect();
        targets.push(t(8, Some(at(1, 0))));
        targets.push(t(9, None));
        assert_eq!(starts(&targets), None);
        // The same eight starting together is a suspected outage.
        targets[7] = t(8, Some(at(58, 30)));
        assert!(starts(&targets).is_some());
    }

    #[test]
    fn slow_monitors_get_their_own_interval_to_notice() {
        let mut targets: Vec<Target> = (1..=3).map(|i| t(i, Some(at(58, 0)))).collect();
        targets.push(Target {
            id: 4,
            failing_since: Some(at(58, 0) + Duration::seconds(290)),
            interval: Duration::seconds(300),
        });
        assert!(starts(&targets).is_some());
    }

    #[test]
    fn fewer_than_three_targets_never_count() {
        let both = [t(1, Some(at(58, 0))), t(2, Some(at(58, 1)))];
        assert_eq!(starts(&both), None);
        assert_eq!(continues(&both, at(58, 0)), None);
    }

    #[test]
    fn the_outage_ends_below_eighty_percent() {
        let failing = [
            t(1, Some(at(58, 0))),
            t(2, Some(at(58, 0))),
            t(3, Some(at(58, 0))),
            t(4, Some(at(58, 0))),
            t(5, None),
        ];
        assert_eq!(
            continues(&failing, at(58, 0)),
            Some(Outage {
                since: at(58, 0),
                failed: 4,
                total: 5
            })
        );
        let back = [
            t(1, Some(at(58, 0))),
            t(2, Some(at(58, 0))),
            t(3, None),
            t(4, None),
            t(5, None),
        ];
        assert_eq!(continues(&back, at(58, 0)), None);
    }
}
