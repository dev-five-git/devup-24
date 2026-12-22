//! When a 점검 repeats (FR-038): weekdays at a time of day, in the time zone of the schedule.

use chrono::{DateTime, Datelike, Days, Duration, NaiveDate, NaiveTime, TimeZone, Utc, Weekday};
use chrono_tz::Tz;

/// One turn of a 점검.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Turn {
    /// The day it begins, in the schedule's time zone: what [이번만 건너뛰기] names it by.
    pub date: NaiveDate,
    pub start: DateTime<Utc>,
    pub end: DateTime<Utc>,
}

impl Turn {
    /// Whether some moment belongs to both. One that begins as the other ends does not touch it.
    pub fn overlaps(&self, other: &Turn) -> bool {
        self.start < other.end && other.start < self.end
    }
}

/// '매주 일요일 03:00~04:00'.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Weekly {
    pub days: Vec<Weekday>,
    pub at: NaiveTime,
    pub length: Duration,
    /// The first day it may fall on.
    pub from: NaiveDate,
    /// 반복 끝 (선택): the last one.
    pub until: Option<NaiveDate>,
    pub zone: Tz,
}

/// The instant a clock in `zone` shows this. Clocks put forward skip some times: then the first
/// moment after the gap. Clocks put back show some twice: then the first of the two.
pub fn instant(zone: Tz, date: NaiveDate, at: NaiveTime) -> DateTime<Utc> {
    let wall = date.and_time(at);
    // Gaps are an hour at most places and a whole day where the date line moved.
    (0..=48)
        .find_map(|quarters| {
            zone.from_local_datetime(&(wall + Duration::minutes(30 * quarters)))
                .earliest()
        })
        .map_or_else(|| wall.and_utc(), |t| t.with_timezone(&Utc))
}

impl Weekly {
    fn turn(&self, date: NaiveDate) -> Turn {
        let start = instant(self.zone, date, self.at);
        Turn {
            date,
            start,
            end: start + self.length,
        }
    }

    /// Every turn that has not ended at `now`, soonest first, the skipped ones too. Without end
    /// when it repeats without one: take as many as are needed.
    pub fn turns(&self, now: DateTime<Utc>) -> impl Iterator<Item = Turn> + '_ {
        // One that is going on began up to its length ago; a day more for the time zones.
        let back = u64::try_from(self.length.num_days()).unwrap_or(0) + 2;
        let today = now.with_timezone(&self.zone).date_naive();
        let first = today
            .checked_sub_days(Days::new(back))
            .map_or(self.from, |d| d.max(self.from));
        let until = self.until.unwrap_or(NaiveDate::MAX);
        let any = !self.days.is_empty();
        first
            .iter_days()
            .take_while(move |d| any && *d <= until)
            .filter(|d| self.days.contains(&d.weekday()))
            .map(|d| self.turn(d))
            .filter(move |t| t.end > now)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use Weekday::*;
    use rstest::rstest;

    fn day(text: &str) -> NaiveDate {
        text.parse().unwrap()
    }

    fn utc(text: &str) -> DateTime<Utc> {
        format!("{text}:00Z").parse().unwrap()
    }

    fn weekly(days: &[Weekday], at: &str, hours: i64, zone: Tz) -> Weekly {
        Weekly {
            days: days.to_vec(),
            at: at.parse().unwrap(),
            length: Duration::hours(hours),
            from: day("2026-12-22"),
            until: None,
            zone,
        }
    }

    fn dates(w: &Weekly, now: &str, n: usize) -> Vec<String> {
        w.turns(utc(now))
            .take(n)
            .map(|t| t.date.to_string())
            .collect()
    }

    /// 확인 기준 of FR-038: 매주 일요일 03시, the next five.
    #[test]
    fn every_sunday_at_three_in_seoul() {
        let w = weekly(&[Sun], "03:00:00", 1, chrono_tz::Asia::Seoul);
        let next: Vec<Turn> = w.turns(utc("2026-12-22T10:00")).take(5).collect();
        assert_eq!(
            next.iter().map(|t| t.date.to_string()).collect::<Vec<_>>(),
            [
                "2026-12-27",
                "2027-01-03",
                "2027-01-10",
                "2027-01-17",
                "2027-01-24"
            ]
        );
        assert_eq!(next[0].start, utc("2026-12-26T18:00"));
        assert_eq!(next[0].end, utc("2026-12-26T19:00"));
    }

    #[rstest]
    #[case::before("2026-12-26T17:59", "2026-12-27")]
    #[case::going_on("2026-12-26T18:30", "2026-12-27")]
    #[case::just_over("2026-12-26T19:00", "2027-01-03")]
    fn a_turn_counts_until_it_ends(#[case] now: &str, #[case] first: &str) {
        let w = weekly(&[Sun], "03:00:00", 1, chrono_tz::Asia::Seoul);
        assert_eq!(dates(&w, now, 1), [first]);
    }

    #[test]
    fn several_days_come_in_order_up_to_the_last() {
        let mut w = weekly(&[Fri, Tue], "23:30:00", 1, chrono_tz::Asia::Seoul);
        w.until = Some(day("2026-12-29"));
        assert_eq!(
            dates(&w, "2026-12-22T00:00", 9),
            ["2026-12-22", "2026-12-25", "2026-12-29"]
        );
        assert!(dates(&w, "2027-01-05T00:00", 9).is_empty());
        w.days.clear();
        assert!(dates(&w, "2026-12-22T00:00", 9).is_empty());
    }

    #[test]
    fn one_that_runs_for_days_is_still_found() {
        let w = weekly(&[Tue], "03:00:00", 72, chrono_tz::Asia::Seoul);
        assert_eq!(dates(&w, "2026-12-24T12:00", 1), ["2026-12-22"]);
    }

    /// New York: clocks go forward on 2027-03-14 at 02:00 and back on 2027-11-07 at 02:00.
    #[rstest]
    #[case::winter("2027-03-07", "03:00:00", "2027-03-07T08:00")]
    #[case::summer("2027-03-21", "03:00:00", "2027-03-21T07:00")]
    #[case::skipped_by_the_clock("2027-03-14", "02:30:00", "2027-03-14T07:00")]
    #[case::shown_twice("2027-11-07", "01:30:00", "2027-11-07T05:30")]
    fn summer_time_keeps_the_time_on_the_clock(
        #[case] date: &str,
        #[case] at: &str,
        #[case] expected: &str,
    ) {
        assert_eq!(
            instant(chrono_tz::America::New_York, day(date), at.parse().unwrap()),
            utc(expected)
        );
    }

    /// Samoa had no 2011-12-30.
    #[test]
    fn a_day_the_calendar_skipped_begins_with_the_next() {
        assert_eq!(
            instant(
                chrono_tz::Pacific::Apia,
                day("2011-12-30"),
                "00:00:00".parse().unwrap()
            ),
            utc("2011-12-30T10:00")
        );
    }

    #[rstest]
    #[case::inside("03:15:00", true)]
    #[case::across_the_end("03:59:00", true)]
    #[case::right_after("04:00:00", false)]
    #[case::right_before("02:00:00", false)]
    fn two_overlap_only_with_a_moment_in_common(#[case] at: &str, #[case] both: bool) {
        let one = |at| {
            weekly(&[Sun], at, 1, chrono_tz::Asia::Seoul)
                .turns(utc("2026-12-22T00:00"))
                .next()
                .unwrap()
        };
        let (a, b) = (one("03:00:00"), one(at));
        assert_eq!((a.overlaps(&b), b.overlaps(&a)), (both, both));
    }
}
