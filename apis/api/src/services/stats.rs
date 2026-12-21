//! SCR-04 감시 상세 for 7 days and more: one bar per day (가용률, 장애 있던 날) and the daily
//! average response time, in the install's local days.

use chrono::{DateTime, Duration, FixedOffset, NaiveDate, Utc};
use serde::Serialize;
use vespera::Schema;

/// One stored check, as the daily view needs it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CheckRow {
    pub checked_at: DateTime<Utc>,
    pub ok: bool,
    pub latency_ms: Option<i32>,
    pub in_maintenance: bool,
}

/// An outage (incident) of the monitor; open ones run until now.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct Span {
    pub started_at: DateTime<Utc>,
    pub resolved_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct Day {
    /// Local date, "2026-11-03".
    pub date: String,
    /// Successful share of the day's checks outside maintenance (two decimals); null without checks.
    pub uptime: Option<f64>,
    pub avg_latency_ms: Option<i32>,
    /// Seconds of outage within the day; > 0 draws the day orange (장애가 있던 날).
    pub incident_seconds: i64,
    /// Outages touching the day, for the bar's balloon ("장애 3분 (09:12~09:15)").
    pub incidents: Vec<Span>,
}

fn local_date(at: DateTime<Utc>, offset: FixedOffset) -> NaiveDate {
    at.with_timezone(&offset).date_naive()
}

fn day_bounds(date: NaiveDate, offset: FixedOffset) -> (DateTime<Utc>, DateTime<Utc>) {
    let start = date
        .and_hms_opt(0, 0, 0)
        .and_then(|t| t.and_local_timezone(offset).single())
        .map_or_else(Utc::now, |t| t.with_timezone(&Utc));
    (start, start + Duration::days(1))
}

fn percent(ok: i64, total: i64) -> Option<f64> {
    (total > 0).then(|| ((ok as f64) * 10000.0 / (total as f64)).floor() / 100.0)
}

/// The last `days` local days ending today, oldest first.
pub fn daily(
    checks: &[CheckRow],
    incidents: &[Span],
    offset: FixedOffset,
    days: i64,
    now: DateTime<Utc>,
) -> Vec<Day> {
    let today = local_date(now, offset);
    (0..days)
        .rev()
        .map(|back| {
            let date = today - Duration::days(back);
            let (start, end) = day_bounds(date, offset);
            let mut total = 0;
            let mut ok = 0;
            let mut latency_sum = 0i64;
            let mut latency_n = 0i64;
            for c in checks
                .iter()
                .filter(|c| c.checked_at >= start && c.checked_at < end)
            {
                if !c.in_maintenance {
                    total += 1;
                    if c.ok {
                        ok += 1;
                    }
                }
                if let (true, Some(ms)) = (c.ok, c.latency_ms) {
                    latency_sum += i64::from(ms);
                    latency_n += 1;
                }
            }
            let (incident_seconds, touching) = outages_on(incidents, date, offset, now);
            Day {
                date: date.format("%Y-%m-%d").to_string(),
                uptime: percent(ok, total),
                avg_latency_ms: (latency_n > 0)
                    .then(|| i32::try_from(latency_sum / latency_n).unwrap_or(i32::MAX)),
                incident_seconds,
                incidents: touching,
            }
        })
        .collect()
}

/// Seconds of outage within a local day and the outages touching it: the same numbers for
/// 04 감시 상세 and the public page (09), so a day never reads differently on the two.
pub fn outages_on(
    incidents: &[Span],
    date: NaiveDate,
    offset: FixedOffset,
    now: DateTime<Utc>,
) -> (i64, Vec<Span>) {
    let (start, end) = day_bounds(date, offset);
    let touching: Vec<Span> = incidents
        .iter()
        .filter(|s| s.started_at < end && s.resolved_at.unwrap_or(now) > start)
        .cloned()
        .collect();
    let seconds = touching
        .iter()
        .map(|s| {
            let from = s.started_at.max(start);
            let to = s.resolved_at.unwrap_or(now).min(end);
            (to - from).num_seconds().max(0)
        })
        .sum();
    (seconds, touching)
}

/// Share of successful checks over the whole range (90일 가용률).
pub fn overall_uptime(checks: &[CheckRow]) -> Option<f64> {
    let counted: Vec<&CheckRow> = checks.iter().filter(|c| !c.in_maintenance).collect();
    percent(
        i64::try_from(counted.iter().filter(|c| c.ok).count()).unwrap_or(i64::MAX),
        i64::try_from(counted.len()).unwrap_or(i64::MAX),
    )
}

/// Average response time of successful checks (24시간 평균).
pub fn average_latency(latencies: &[i32]) -> Option<i32> {
    if latencies.is_empty() {
        return None;
    }
    let sum: i64 = latencies.iter().map(|&ms| i64::from(ms)).sum();
    i32::try_from(sum / i64::try_from(latencies.len()).unwrap_or(1)).ok()
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::TimeZone;

    fn kst() -> FixedOffset {
        FixedOffset::east_opt(9 * 3600).unwrap()
    }

    fn at(day: u32, h: u32, m: u32) -> DateTime<Utc> {
        kst()
            .with_ymd_and_hms(2026, 11, day, h, m, 0)
            .unwrap()
            .with_timezone(&Utc)
    }

    fn check(day: u32, h: u32, ok: bool, ms: i32) -> CheckRow {
        CheckRow {
            checked_at: at(day, h, 0),
            ok,
            latency_ms: ok.then_some(ms),
            in_maintenance: false,
        }
    }

    #[test]
    fn days_follow_the_install_time_zone() {
        // 00:30 KST on the 3rd is still the 2nd in UTC, but belongs to the 3rd here.
        let checks = vec![
            CheckRow {
                checked_at: at(3, 0, 30),
                ok: true,
                latency_ms: Some(100),
                in_maintenance: false,
            },
            check(3, 12, false, 0),
            check(3, 13, true, 300),
            check(2, 23, true, 50),
        ];
        let days = daily(&checks, &[], kst(), 2, at(3, 15, 0));
        assert_eq!(days.len(), 2);
        assert_eq!(days[0].date, "2026-11-02");
        assert_eq!(days[0].avg_latency_ms, Some(50));
        assert_eq!(days[1].date, "2026-11-03");
        assert_eq!(days[1].uptime, Some(66.66));
        assert_eq!(days[1].avg_latency_ms, Some(200));
        assert_eq!(days[1].incident_seconds, 0);
    }

    #[test]
    fn outages_mark_the_days_they_touch() {
        let spans = vec![
            Span {
                started_at: at(3, 9, 12),
                resolved_at: Some(at(3, 9, 15)),
            },
            Span {
                started_at: at(4, 23, 50),
                resolved_at: None,
            },
        ];
        let days = daily(&[], &spans, kst(), 3, at(5, 0, 10));
        assert_eq!(days[0].incident_seconds, 180);
        assert_eq!(days[0].incidents.len(), 1);
        assert_eq!(days[0].uptime, None);
        assert_eq!(days[1].incident_seconds, 600);
        assert_eq!(days[2].incident_seconds, 600);
    }

    #[test]
    fn overall_and_average() {
        let mut checks = vec![check(3, 1, true, 100), check(3, 2, false, 0)];
        checks.push(CheckRow {
            in_maintenance: true,
            ..check(3, 3, false, 0)
        });
        assert_eq!(overall_uptime(&checks), Some(50.0));
        assert_eq!(overall_uptime(&[]), None);
        assert_eq!(average_latency(&[100, 200, 301]), Some(200));
        assert_eq!(average_latency(&[]), None);
    }
}
