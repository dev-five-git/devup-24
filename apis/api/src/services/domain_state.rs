//! 자체 도메인의 연결 상태 (FR-035, SCR-08-6): what one look at a domain means, and when to look
//! again. No network here; services/page_domain.rs looks.

use std::collections::BTreeSet;
use std::net::IpAddr;

use chrono::{DateTime, Duration, Utc};
use serde::{Deserialize, Serialize};
use vespera::Schema;

/// 저장하거나 [지금 다시 확인]을 누른 뒤, and after a lost connection: every hour for a day.
const TRYING: Duration = Duration::hours(24);
const TRY_EVERY: Duration = Duration::hours(1);
/// 연결된 뒤에는 하루에 한 번.
const CONNECTED_EVERY: Duration = Duration::hours(24);

/// Where a name leads now.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Records {
    /// Lowercase, without the last dot.
    pub cname: Option<String>,
    pub ips: BTreeSet<IpAddr>,
}

impl Records {
    /// The same place as before (유진 12/22): a CNAME is compared with a CNAME only; without one, one
    /// address in common is enough, for services that change some of theirs.
    pub fn same_place(&self, before: &Self) -> bool {
        match (&self.cname, &before.cname) {
            (None, None) => !self.ips.is_disjoint(&before.ips),
            (now, before) => now == before,
        }
    }
}

/// What answered at https://{domain}.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Answer {
    /// This server, asked by that name.
    Own,
    /// This server, but the proxy gave it another name (Host).
    OwnByAnotherName,
    AnotherServer,
    BadCertificate,
    NoConnection,
}

/// One look at the domain.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Look {
    pub answer: Answer,
    /// None: this server could not ask the DNS.
    pub records: Option<Records>,
    /// The records lead to the 외부 접속 주소.
    pub leads_here: bool,
}

/// Why it is not connected; the screen has the words for each.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Schema)]
#[serde(rename_all = "camelCase")]
pub enum Reason {
    /// No record, or one leading elsewhere (08-6-3).
    Dns,
    /// 08-6-7.
    Certificate,
    NoConnection,
    DnsUnknown,
    HostNotPassed,
    AnotherServer,
}

impl Look {
    /// None: connected. The DNS only explains a failure: behind a service like Cloudflare it never
    /// leads here, and the domain opens all the same.
    fn reason(&self) -> Option<Reason> {
        match self.answer {
            Answer::Own => return None,
            Answer::OwnByAnotherName => return Some(Reason::HostNotPassed),
            _ => {}
        }
        if self.records.is_none() {
            return Some(Reason::DnsUnknown);
        }
        if !self.leads_here {
            return Some(Reason::Dns);
        }
        Some(match self.answer {
            Answer::BadCertificate => Reason::Certificate,
            Answer::NoConnection => Reason::NoConnection,
            _ => Reason::AnotherServer,
        })
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub enum DomainState {
    /// 연결 확인 중
    Checking,
    /// 연결됨
    Connected,
    /// 설정이 필요합니다
    NeedsSetup,
}

/// What is kept of a domain between looks.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Connection {
    pub connected: bool,
    /// It was connected and is not any more (08-6-8): when that was first found, which the looks
    /// after it do not change (유진 12/22).
    pub lost_at: Option<DateTime<Utc>>,
    pub reason: Option<Reason>,
    /// Looked at every hour until then.
    pub trying_until: DateTime<Utc>,
    pub checked_at: Option<DateTime<Utc>>,
    /// Where it led when an admin's browser found this server there. This server may not reach
    /// its own public address, so then only a change of these counts as lost.
    pub seen_from_outside: Option<Records>,
}

impl Connection {
    /// Just saved.
    pub fn new(now: DateTime<Utc>) -> Self {
        Self {
            connected: false,
            lost_at: None,
            reason: None,
            trying_until: now + TRYING,
            checked_at: None,
            seen_from_outside: None,
        }
    }

    pub fn state(&self, now: DateTime<Utc>) -> DomainState {
        if self.connected {
            DomainState::Connected
        } else if self.lost_at.is_some() || now >= self.trying_until {
            DomainState::NeedsSetup
        } else {
            DomainState::Checking
        }
    }

    /// [지금 다시 확인]: another day of trying.
    pub fn try_again(&mut self, now: DateTime<Utc>) {
        self.trying_until = now + TRYING;
    }

    /// Still looked at by itself; false once the day of trying is over.
    pub fn goes_on(&self, now: DateTime<Utc>) -> bool {
        self.next_look(now).is_some()
    }

    /// When to look again by itself. None: it has stopped.
    pub fn next_look(&self, now: DateTime<Utc>) -> Option<DateTime<Utc>> {
        let Some(last) = self.checked_at else {
            return Some(now);
        };
        if self.connected {
            return Some(last + CONNECTED_EVERY);
        }
        (last < self.trying_until).then(|| (last + TRY_EVERY).min(self.trying_until))
    }

    /// Still connected although this server did not get there itself.
    fn holds(&self, look: &Look) -> bool {
        let Some(before) = self.seen_from_outside.as_ref().filter(|_| self.connected) else {
            return false;
        };
        look.answer == Answer::NoConnection
            && look
                .records
                .as_ref()
                .is_none_or(|now| look.leads_here || now.same_place(before))
    }

    /// Takes in one look. `outside`: an admin's browser found this server there just now.
    pub fn take(&mut self, look: &Look, outside: bool, now: DateTime<Utc>) {
        self.checked_at = Some(now);
        if outside {
            self.seen_from_outside = Some(look.records.clone().unwrap_or_default());
        }
        let reason = look.reason();
        if outside || reason.is_none() || self.holds(look) {
            self.connected = true;
            self.lost_at = None;
            self.reason = None;
            return;
        }
        if self.connected {
            self.lost_at = Some(now);
            self.trying_until = now + TRYING;
        }
        self.connected = false;
        self.seen_from_outside = None;
        self.reason = reason;
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use rstest::rstest;

    fn at(hours: i64) -> DateTime<Utc> {
        DateTime::from_timestamp(1_797_940_800, 0).unwrap() + Duration::hours(hours)
    }

    fn records(cname: Option<&str>, ips: &[&str]) -> Records {
        Records {
            cname: cname.map(str::to_string),
            ips: ips.iter().map(|ip| ip.parse().unwrap()).collect(),
        }
    }

    fn look(answer: Answer, records: Option<Records>, leads_here: bool) -> Look {
        Look {
            answer,
            records,
            leads_here,
        }
    }

    fn here(answer: Answer) -> Look {
        look(answer, Some(records(Some("monitor.devfive.kr"), &[])), true)
    }

    fn cdn(answer: Answer, ip: &str) -> Look {
        look(answer, Some(records(None, &[ip])), false)
    }

    #[rstest]
    #[case::same_cname(records(Some("a.kr"), &["1.1.1.1"]), records(Some("a.kr"), &["2.2.2.2"]), true)]
    #[case::another_cname(records(Some("b.kr"), &["1.1.1.1"]), records(Some("a.kr"), &["1.1.1.1"]), false)]
    #[case::cname_gone(records(None, &["1.1.1.1"]), records(Some("a.kr"), &["1.1.1.1"]), false)]
    #[case::one_in_common(records(None, &["1.1.1.1", "3.3.3.3"]), records(None, &["2.2.2.2", "1.1.1.1"]), true)]
    #[case::none_in_common(records(None, &["3.3.3.3"]), records(None, &["1.1.1.1"]), false)]
    #[case::nothing_left(records(None, &[]), records(None, &["1.1.1.1"]), false)]
    fn records_are_compared(#[case] now: Records, #[case] before: Records, #[case] same: bool) {
        assert_eq!(now.same_place(&before), same);
    }

    #[rstest]
    #[case::own(here(Answer::Own), None)]
    #[case::own_behind_a_cdn(cdn(Answer::Own, "104.16.0.1"), None)]
    #[case::own_without_dns(look(Answer::Own, None, false), None)]
    #[case::host(here(Answer::OwnByAnotherName), Some(Reason::HostNotPassed))]
    #[case::no_records(look(Answer::NoConnection, Some(records(None, &[])), false), Some(Reason::Dns))]
    #[case::elsewhere(cdn(Answer::AnotherServer, "203.0.113.10"), Some(Reason::Dns))]
    #[case::elsewhere_certificate(cdn(Answer::BadCertificate, "203.0.113.10"), Some(Reason::Dns))]
    #[case::certificate(here(Answer::BadCertificate), Some(Reason::Certificate))]
    #[case::closed(here(Answer::NoConnection), Some(Reason::NoConnection))]
    #[case::another(here(Answer::AnotherServer), Some(Reason::AnotherServer))]
    #[case::no_dns(look(Answer::NoConnection, None, false), Some(Reason::DnsUnknown))]
    fn a_look_says_why(#[case] look: Look, #[case] reason: Option<Reason>) {
        assert_eq!(look.reason(), reason);
    }

    /// Hours after saving, with every look failing.
    #[rstest]
    #[case::saved(0, DomainState::Checking, Some(1))]
    #[case::next_day(23, DomainState::Checking, Some(24))]
    #[case::a_day_over(24, DomainState::NeedsSetup, None)]
    fn it_is_tried_every_hour_for_a_day(
        #[case] hour: i64,
        #[case] state: DomainState,
        #[case] next: Option<i64>,
    ) {
        let mut c = Connection::new(at(0));
        assert_eq!(c.next_look(at(0)), Some(at(0)));
        for h in 0..=hour {
            c.take(&here(Answer::NoConnection), false, at(h));
        }
        assert_eq!(c.state(at(hour)), state);
        assert_eq!(c.next_look(at(hour)), next.map(at));
    }

    #[test]
    fn asked_again_it_is_tried_for_another_day() {
        let mut c = Connection::new(at(0));
        c.take(&here(Answer::NoConnection), false, at(24));
        assert_eq!(c.next_look(at(30)), None);
        c.try_again(at(30));
        c.take(&here(Answer::NoConnection), false, at(30));
        assert_eq!(c.state(at(30)), DomainState::Checking);
        assert_eq!(c.next_look(at(30)), Some(at(31)));
    }

    #[test]
    fn a_connected_one_is_looked_at_daily_and_tried_again_once_lost() {
        let mut c = Connection::new(at(0));
        c.take(&here(Answer::Own), false, at(2));
        assert_eq!(c.state(at(2)), DomainState::Connected);
        assert_eq!(c.next_look(at(2)), Some(at(26)));

        c.take(&cdn(Answer::NoConnection, "203.0.113.10"), false, at(26));
        assert_eq!(c.state(at(26)), DomainState::NeedsSetup);
        assert_eq!(c.lost_at, Some(at(26)));
        assert_eq!(c.reason, Some(Reason::Dns));
        assert_eq!(c.next_look(at(26)), Some(at(27)));
        // A day later it stops. When it was lost stays, over the looks and over being asked again.
        c.take(&cdn(Answer::NoConnection, "203.0.113.10"), false, at(50));
        assert_eq!((c.next_look(at(50)), c.lost_at), (None, Some(at(26))));
        c.try_again(at(50));
        assert_eq!(c.state(at(50)), DomainState::NeedsSetup);

        c.take(&here(Answer::Own), false, at(51));
        assert_eq!((c.state(at(51)), c.lost_at), (DomainState::Connected, None));
    }

    /// Found by an admin's browser behind a CDN, from a server that cannot get out.
    #[rstest]
    #[case::cannot_connect(cdn(Answer::NoConnection, "104.16.0.1"), None)]
    #[case::cannot_ask_the_dns(look(Answer::NoConnection, None, false), None)]
    #[case::moved_here(here(Answer::NoConnection), None)]
    #[case::moved_away(cdn(Answer::NoConnection, "203.0.113.10"), Some(Reason::Dns))]
    #[case::certificate(here(Answer::BadCertificate), Some(Reason::Certificate))]
    #[case::another_server(here(Answer::AnotherServer), Some(Reason::AnotherServer))]
    #[case::host(
        cdn(Answer::OwnByAnotherName, "104.16.0.1"),
        Some(Reason::HostNotPassed)
    )]
    fn seen_from_outside_it_holds_until_something_changes(
        #[case] next: Look,
        #[case] reason: Option<Reason>,
    ) {
        let mut c = Connection::new(at(0));
        c.take(&cdn(Answer::NoConnection, "104.16.0.1"), true, at(0));
        assert_eq!(c.state(at(0)), DomainState::Connected);
        c.take(&next, false, at(24));
        assert_eq!((c.connected, c.reason), (reason.is_none(), reason));
    }

    /// Without the browser's word, not getting there is not connected.
    #[test]
    fn a_server_that_got_there_before_and_cannot_now_has_lost_it() {
        let mut c = Connection::new(at(0));
        c.take(&here(Answer::Own), false, at(0));
        c.take(&here(Answer::NoConnection), false, at(24));
        assert_eq!(
            (c.lost_at, c.reason),
            (Some(at(24)), Some(Reason::NoConnection))
        );
    }

    #[test]
    fn found_again_from_outside_it_remembers_the_new_place() {
        let mut c = Connection::new(at(0));
        c.take(&cdn(Answer::NoConnection, "104.16.0.1"), true, at(0));
        c.take(&cdn(Answer::NoConnection, "172.64.0.1"), true, at(1));
        c.take(&cdn(Answer::NoConnection, "172.64.0.1"), false, at(25));
        assert!(c.connected);
        c.take(&cdn(Answer::NoConnection, "104.16.0.1"), false, at(49));
        assert!(!c.connected);
    }
}
