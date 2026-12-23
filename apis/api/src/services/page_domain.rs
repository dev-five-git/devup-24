//! 자체 도메인 (FR-035): the name a page is given, and one look at where it leads. What a look
//! means is in services/domain_state.rs.

use std::collections::BTreeSet;
use std::net::IpAddr;
use std::time::Duration;

use chrono::{DateTime, Utc};
use hickory_resolver::proto::rr::{RData, RecordType};
use sea_orm::{ActiveModelTrait, IntoActiveModel, Set};
use sea_orm::{ColumnTrait, ConnectionTrait, DatabaseConnection, DbErr, EntityTrait, QueryFilter};
use serde::{Deserialize, Serialize};
use vespera::Schema;
use vespera::axum::http::HeaderMap;

use crate::engine::check::build_resolver;
use crate::models::status_page_domain::{self, Model};
use crate::services::domain_state::{Answer, Connection, Look, Records};
use crate::services::secrets::{self, Secret};
use crate::services::settings;

const TIMEOUT: Duration = Duration::from_secs(10);
/// How long a browser may take from asking the domain to handing the proof over.
const PROOF_SECONDS: i64 = 60;

/// "https://Status.devfive.kr/" → "status.devfive.kr". None: more than a domain (a path, a port,
/// a blank), no dot in it, or an IP address (08-6-5).
pub fn domain_of(input: &str) -> Option<String> {
    let text = input.trim().to_lowercase();
    let text = text
        .strip_prefix("https://")
        .or_else(|| text.strip_prefix("http://"))
        .unwrap_or(&text);
    let text = text.strip_suffix('/').unwrap_or(text);
    if text.is_empty() || text.contains(['/', ':', '?', '#', '@', '\\']) {
        return None;
    }
    // Its own rules for a host: no blanks, and Korean names in the form the DNS uses.
    let url = reqwest::Url::parse(&format!("https://{text}/")).ok()?;
    let host = url.domain()?.trim_end_matches('.');
    let labels: Vec<&str> = host.split('.').collect();
    let fine = |label: &&str| {
        (1..=63).contains(&label.len())
            && !label.starts_with('-')
            && !label.ends_with('-')
            && label
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || b"-_".contains(&b))
    };
    (labels.len() > 1 && host.len() <= 253 && labels.iter().all(fine)).then(|| host.to_string())
}

/// What the customer puts into the DNS (08-6): a CNAME to the 외부 접속 주소, or an A or AAAA record
/// when that is an IP address.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct Wanted {
    /// CNAME, A or AAAA.
    pub kind: String,
    pub value: String,
}

/// The names a request was asked by, X-Forwarded-Host and Host, set by the screens' server
/// (lib/request-guard.ts) over whatever was sent under this name.
const NAMES_HEADER: &str = "x-devup24-names";

pub fn names_asked(headers: &HeaderMap) -> Vec<String> {
    headers
        .get(NAMES_HEADER)
        .and_then(|v| v.to_str().ok())
        .unwrap_or_default()
        .split(',')
        .map(|name| name.trim().to_string())
        .filter(|name| !name.is_empty() && !name.contains(' '))
        .collect()
}

/// Whether a name of a request ("status.devfive.kr:443") is this domain.
pub fn is_name(name: &str, domain: &str) -> bool {
    let host = name.rsplit_once(':').map_or(name, |(host, _)| host);
    host.trim_end_matches('.').eq_ignore_ascii_case(domain)
}

/// The domain of the 외부 접속 주소, if it is one and not an IP address.
pub fn external_domain(external: &str) -> Option<String> {
    wanted(external)
        .filter(|w| w.kind == "CNAME")
        .map(|w| w.value)
}

/// `external`: the 외부 접속 주소, an origin.
pub fn wanted(external: &str) -> Option<Wanted> {
    let url = reqwest::Url::parse(external).ok()?;
    let host = url.host_str()?;
    let value = host.trim_matches(['[', ']']).to_string();
    let kind = match value.parse::<IpAddr>() {
        Ok(IpAddr::V4(_)) => "A",
        Ok(IpAddr::V6(_)) => "AAAA",
        Err(_) => "CNAME",
    };
    Some(Wanted {
        kind: kind.to_string(),
        value,
    })
}

/// Whether the records lead to the 외부 접속 주소. A name may lead there by the same addresses too: a
/// root domain (devfive.kr) cannot have a CNAME.
pub fn leads_to(records: &Records, wanted: &Wanted, its_ips: &BTreeSet<IpAddr>) -> bool {
    records.cname.as_deref() == Some(wanted.value.as_str())
        || wanted
            .value
            .parse()
            .is_ok_and(|ip: IpAddr| records.ips.contains(&ip))
        || !records.ips.is_disjoint(its_ips)
}

/// None: the DNS could not be asked. No record at all is an answer too.
async fn records_of(name: &str) -> Option<Records> {
    let resolver = build_resolver(None, TIMEOUT).ok()?;
    let mut found = Records::default();
    let mut answered = false;
    for kind in [RecordType::A, RecordType::AAAA] {
        match tokio::time::timeout(TIMEOUT, resolver.lookup(format!("{name}."), kind)).await {
            Ok(Ok(lookup)) => {
                answered = true;
                for record in lookup.answers() {
                    match &record.data {
                        // The first one is the domain's own; the rest are where that leads.
                        RData::CNAME(to) if found.cname.is_none() => {
                            let to = to.to_string().to_lowercase();
                            found.cname = Some(to.trim_end_matches('.').to_string());
                        }
                        RData::A(ip) => {
                            found.ips.insert(IpAddr::V4(ip.0));
                        }
                        RData::AAAA(ip) => {
                            found.ips.insert(IpAddr::V6(ip.0));
                        }
                        _ => {}
                    }
                }
            }
            Ok(Err(e)) if e.is_no_records_found() || e.is_nx_domain() => answered = true,
            _ => {}
        }
    }
    answered.then_some(found)
}

/// What this server answers at /api/public/domain-check, by whatever name it was asked.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct DomainAnswer {
    /// Only this server can make one, and read it: the names it was asked by, and when.
    pub proof: String,
}

/// `names`: X-Forwarded-Host and Host. Either one will do (유진 12/22).
pub fn answer(names: &[String], now: DateTime<Utc>) -> DomainAnswer {
    let said = format!("{} {}", now.timestamp(), names.join(" "));
    DomainAnswer {
        proof: secrets::seal(Secret::DomainProof, &said),
    }
}

/// What a proof handed over for this domain tells.
pub fn read_proof(proof: &str, domain: &str, now: DateTime<Utc>) -> Answer {
    // Text that was never sealed reads as it is: anybody could write that.
    let said = secrets::is_sealed(proof)
        .then(|| secrets::open(Secret::DomainProof, proof).ok())
        .flatten();
    let Some((at, names)) = said.as_deref().and_then(|s| s.split_once(' ')) else {
        return Answer::AnotherServer;
    };
    let age = at.parse().map(|at: i64| now.timestamp() - at);
    if !age.is_ok_and(|age| (0..=PROOF_SECONDS).contains(&age)) {
        return Answer::AnotherServer;
    }
    if names.split(' ').any(|name| is_name(name, domain)) {
        Answer::Own
    } else {
        Answer::OwnByAnotherName
    }
}

fn is_certificate(error: &reqwest::Error) -> bool {
    let mut cause: Option<&dyn std::error::Error> = Some(error);
    while let Some(e) = cause {
        if e.to_string().contains("invalid peer certificate") {
            return true;
        }
        cause = e.source();
    }
    false
}

async fn ask(domain: &str) -> Answer {
    // Redirects are not followed: where they lead is not this domain.
    let client = reqwest::Client::builder()
        .timeout(TIMEOUT)
        .redirect(reqwest::redirect::Policy::none())
        .build();
    let Ok(client) = client else {
        return Answer::NoConnection;
    };
    let sent = client
        .get(format!("https://{domain}/api/public/domain-check"))
        .send()
        .await;
    match sent {
        Ok(response) => match response.json::<DomainAnswer>().await {
            Ok(answer) => read_proof(&answer.proof, domain, Utc::now()),
            Err(_) => Answer::AnotherServer,
        },
        Err(e) if is_certificate(&e) => Answer::BadCertificate,
        Err(_) => Answer::NoConnection,
    }
}

/// One look at the domain from this server. `external`: the 외부 접속 주소, if there is one.
pub async fn look(domain: &str, external: Option<&str>) -> Look {
    // The 체험판 asks nobody: every domain opens.
    if cfg!(feature = "demo") {
        return Look {
            answer: Answer::Own,
            records: None,
            leads_here: true,
        };
    }
    let wanted = external.and_then(wanted);
    let its_ips = async {
        match &wanted {
            Some(w) if w.kind == "CNAME" => records_of(&w.value).await.unwrap_or_default().ips,
            _ => BTreeSet::new(),
        }
    };
    let (answer, records, its_ips) = tokio::join!(ask(domain), records_of(domain), its_ips);
    let leads_here = match (&records, &wanted) {
        (Some(records), Some(wanted)) => leads_to(records, wanted, &its_ips),
        _ => false,
    };
    Look {
        answer,
        records,
        leads_here,
    }
}

/// How often the domains are gone through for those whose time has come.
const ROUND: Duration = Duration::from_secs(60);

fn json<T: Serialize>(value: &T) -> serde_json::Value {
    serde_json::to_value(value).expect("plain data")
}

pub fn connection_of(row: &Model) -> Connection {
    let records = |stored: &Option<serde_json::Value>| {
        stored
            .clone()
            .and_then(|v| serde_json::from_value::<Records>(v).ok())
    };
    Connection {
        connected: row.connected,
        lost_at: row.lost_at.map(|t| t.with_timezone(&Utc)),
        reason: row
            .reason
            .clone()
            .and_then(|r| serde_json::from_value(serde_json::Value::String(r)).ok()),
        trying_until: row.trying_until.with_timezone(&Utc),
        checked_at: row.checked_at.map(|t| t.with_timezone(&Utc)),
        seen_from_outside: records(&row.seen_from_outside),
    }
}

/// 지금 값: where the DNS led at the last look. None: it could not be asked, or nobody looked yet.
pub fn records_at(row: &Model) -> Option<Records> {
    serde_json::from_value(row.records.clone()?).ok()
}

fn put(row: Model, c: &Connection) -> status_page_domain::ActiveModel {
    let mut am = row.into_active_model();
    am.connected = Set(c.connected);
    am.lost_at = Set(c.lost_at.map(|t| t.fixed_offset()));
    am.reason = Set(c.reason.and_then(|r| json(&r).as_str().map(str::to_string)));
    am.trying_until = Set(c.trying_until.fixed_offset());
    am.checked_at = Set(c.checked_at.map(|t| t.fixed_offset()));
    am.seen_from_outside = Set(c.seen_from_outside.as_ref().map(json));
    am
}

pub async fn of_page<C: ConnectionTrait>(db: &C, page_id: i32) -> Result<Option<Model>, DbErr> {
    status_page_domain::Entity::find_by_id(page_id)
        .one(db)
        .await
}

/// The page this domain opens, connected or not: what a look found is only for the screen.
pub async fn owner<C: ConnectionTrait>(db: &C, domain: &str) -> Result<Option<Model>, DbErr> {
    status_page_domain::Entity::find()
        .filter(status_page_domain::Column::Domain.eq(domain))
        .one(db)
        .await
}

/// Gives the page this domain, to be looked at from now on. The same one again changes nothing.
pub async fn give<C: ConnectionTrait>(
    db: &C,
    page_id: i32,
    domain: &str,
    now: DateTime<Utc>,
) -> Result<(), DbErr> {
    let old = of_page(db, page_id).await?;
    if old.as_ref().is_some_and(|row| row.domain == domain) {
        return Ok(());
    }
    take_away(db, page_id).await?;
    let c = Connection::new(now);
    status_page_domain::ActiveModel {
        status_page_id: Set(page_id),
        domain: Set(domain.to_string()),
        connected: Set(c.connected),
        trying_until: Set(c.trying_until.fixed_offset()),
        created_at: Set(now.fixed_offset()),
        ..Default::default()
    }
    .insert(db)
    .await?;
    Ok(())
}

pub async fn take_away<C: ConnectionTrait>(db: &C, page_id: i32) -> Result<(), DbErr> {
    status_page_domain::Entity::delete_by_id(page_id)
        .exec(db)
        .await?;
    Ok(())
}

/// Keeps what a look found, unless the page was given another domain while it took place.
/// `outside`: an admin's browser found this server there. `again`: [지금 다시 확인].
pub async fn keep(
    db: &DatabaseConnection,
    page_id: i32,
    domain: &str,
    look: &Look,
    outside: bool,
    again: bool,
    now: DateTime<Utc>,
) -> Result<(), DbErr> {
    let Some(row) = of_page(db, page_id).await?.filter(|r| r.domain == domain) else {
        return Ok(());
    };
    let mut c = connection_of(&row);
    if again {
        c.try_again(now);
    }
    c.take(look, outside, now);
    let mut am = put(row, &c);
    am.records = Set(look.records.as_ref().map(json));
    match am.update(db).await {
        // Taken away just now.
        Err(DbErr::RecordNotUpdated) => Ok(()),
        other => other.map(|_| ()),
    }
}

/// Looks at every domain whose time has come.
pub async fn look_at_due(db: &DatabaseConnection, now: DateTime<Utc>) -> Result<(), DbErr> {
    let rows = status_page_domain::Entity::find().all(db).await?;
    let due = |row: &Model| {
        connection_of(row)
            .next_look(now)
            .is_some_and(|at| at <= now)
    };
    let external = settings::external_url(db).await?;
    for row in rows.into_iter().filter(due) {
        let found = look(&row.domain, external.as_deref()).await;
        keep(
            db,
            row.status_page_id,
            &row.domain,
            &found,
            false,
            false,
            Utc::now(),
        )
        .await?;
    }
    Ok(())
}

pub async fn run(db: DatabaseConnection) {
    // The 체험판 asks nobody.
    if cfg!(feature = "demo") {
        return;
    }
    loop {
        tokio::time::sleep(ROUND).await;
        if let Err(e) = look_at_due(&db, Utc::now()).await {
            say_err!("[자체 도메인] 연결을 확인하지 못했습니다. 잠시 뒤 다시 합니다: {e}");
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use rstest::rstest;

    #[rstest]
    #[case::as_it_is("status.devfive.kr", Some("status.devfive.kr"))]
    #[case::pasted("  https://Status.devfive.kr/ ", Some("status.devfive.kr"))]
    #[case::root("devfive.kr", Some("devfive.kr"))]
    #[case::korean("상태.한국", Some("xn--9b0b45d.xn--3e0b707e"))]
    #[case::path("status.devfive.kr/page", None)]
    #[case::port("status.devfive.kr:8443", None)]
    #[case::blank("status devfive.kr", None)]
    #[case::no_dot("localhost", None)]
    #[case::two_dots("status..kr", None)]
    #[case::hyphen("-status.devfive.kr", None)]
    #[case::ipv4("203.0.113.10", None)]
    #[case::ipv6("[2001:db8::1]", None)]
    #[case::sign_in("me@status.devfive.kr", None)]
    #[case::empty("https://", None)]
    fn only_a_domain_is_taken(#[case] typed: &str, #[case] domain: Option<&str>) {
        let found = domain_of(typed);
        // The exact form of a Korean name is the library's; that it is one the DNS takes is ours.
        if typed.is_ascii() {
            assert_eq!(found.as_deref(), domain);
        } else {
            assert!(found.is_some_and(|d| d.is_ascii() && d.starts_with("xn--")));
        }
    }

    #[rstest]
    #[case::name("https://monitor.devfive.kr", "CNAME", "monitor.devfive.kr")]
    #[case::with_a_port("https://monitor.devfive.kr:8443", "CNAME", "monitor.devfive.kr")]
    #[case::ipv4("http://203.0.113.10:3000", "A", "203.0.113.10")]
    #[case::ipv6("http://[2001:db8::1]:3000", "AAAA", "2001:db8::1")]
    fn the_dns_value_comes_from_the_external_address(
        #[case] external: &str,
        #[case] kind: &str,
        #[case] value: &str,
    ) {
        let w = wanted(external).unwrap();
        assert_eq!((w.kind.as_str(), w.value.as_str()), (kind, value));
    }

    fn ips(list: &[&str]) -> BTreeSet<IpAddr> {
        list.iter().map(|ip| ip.parse().unwrap()).collect()
    }

    #[rstest]
    #[case::cname(Some("monitor.devfive.kr"), &[], "https://monitor.devfive.kr", true)]
    #[case::same_address(None, &["203.0.113.10"], "https://monitor.devfive.kr", true)]
    #[case::elsewhere(Some("a.kr"), &["198.51.100.7"], "https://monitor.devfive.kr", false)]
    #[case::nothing(None, &[], "https://monitor.devfive.kr", false)]
    #[case::ip(None, &["203.0.113.10"], "http://203.0.113.10", true)]
    #[case::another_ip(None, &["198.51.100.7"], "http://203.0.113.10", false)]
    fn records_lead_here_or_not(
        #[case] cname: Option<&str>,
        #[case] own: &[&str],
        #[case] external: &str,
        #[case] here: bool,
    ) {
        let records = Records {
            cname: cname.map(str::to_string),
            ips: ips(own),
        };
        let wanted = wanted(external).unwrap();
        // Where monitor.devfive.kr leads.
        let its = if wanted.kind == "CNAME" {
            ips(&["203.0.113.10"])
        } else {
            BTreeSet::new()
        };
        assert_eq!(leads_to(&records, &wanted, &its), here);
    }

    #[rstest]
    #[case::host(&["status.devfive.kr"], 0, Answer::Own)]
    #[case::forwarded(&["status.devfive.kr", "127.0.0.1:3000"], 5, Answer::Own)]
    #[case::only_the_second(&["monitor.devfive.kr", "Status.devfive.kr:443"], 5, Answer::Own)]
    #[case::host_not_passed(&["127.0.0.1:3000"], 0, Answer::OwnByAnotherName)]
    #[case::a_part_of_it(&["devfive.kr"], 0, Answer::OwnByAnotherName)]
    #[case::late(&["status.devfive.kr"], 61, Answer::AnotherServer)]
    #[case::from_later(&["status.devfive.kr"], -5, Answer::AnotherServer)]
    fn a_proof_tells_by_which_name_it_was_asked(
        #[case] names: &[&str],
        #[case] seconds: i64,
        #[case] told: Answer,
    ) {
        let now = Utc::now();
        let names: Vec<String> = names.iter().map(|n| (*n).to_string()).collect();
        let made = answer(&names, now - chrono::Duration::seconds(seconds));
        assert_eq!(read_proof(&made.proof, "status.devfive.kr", now), told);
    }

    #[test]
    fn a_made_up_proof_is_another_server() {
        let now = Utc::now();
        let said = format!("{} status.devfive.kr", now.timestamp());
        for proof in [
            said.clone(),
            secrets::seal(Secret::Webhook, &said),
            "enc:v1:AAAA".to_string(),
            String::new(),
        ] {
            assert_eq!(
                read_proof(&proof, "status.devfive.kr", now),
                Answer::AnotherServer
            );
        }
    }

    async fn page(db: &DatabaseConnection, slug: &str) -> i32 {
        use crate::models::status_page;
        use crate::services::summaries::testing;
        status_page::ActiveModel {
            customer_id: Set(testing::monitor(db).await.customer_id),
            slug: Set(slug.to_string()),
            title: Set(slug.to_string()),
            is_published: Set(true),
            created_at: Set(Utc::now().fixed_offset()),
            ..Default::default()
        }
        .insert(db)
        .await
        .unwrap()
        .id
    }

    fn found(answer: Answer, ip: &str) -> Look {
        Look {
            answer,
            records: Some(Records {
                cname: None,
                ips: ips(&[ip]),
            }),
            leads_here: false,
        }
    }

    #[tokio::test]
    async fn what_a_look_found_is_kept_as_it_was() {
        let db = crate::services::summaries::testing::db().await;
        let id = page(&db, "some").await;
        let now = DateTime::from_timestamp(1_797_940_800, 0).unwrap();
        give(&db, id, "status.devfive.kr", now).await.unwrap();
        let there = found(Answer::NoConnection, "104.16.0.1");
        let mut c = Connection::new(now);
        for (look, outside, minutes) in [
            (&there, true, 0),
            (&there, false, 5),
            (&found(Answer::NoConnection, "203.0.113.10"), false, 10),
        ] {
            let at = now + chrono::Duration::minutes(minutes);
            c.take(look, outside, at);
            keep(&db, id, "status.devfive.kr", look, outside, false, at)
                .await
                .unwrap();
            let row = of_page(&db, id).await.unwrap().unwrap();
            assert_eq!(connection_of(&row), c);
            assert_eq!(records_at(&row), look.records);
        }
        assert!(c.lost_at.is_some() && c.reason.is_some());
    }

    #[tokio::test]
    async fn another_domain_starts_over_and_the_same_one_does_not() {
        let db = crate::services::summaries::testing::db().await;
        let id = page(&db, "some").await;
        let now = Utc::now();
        give(&db, id, "status.devfive.kr", now).await.unwrap();
        let own = found(Answer::Own, "203.0.113.10");
        keep(&db, id, "status.devfive.kr", &own, false, false, now)
            .await
            .unwrap();
        give(&db, id, "status.devfive.kr", now).await.unwrap();
        assert!(of_page(&db, id).await.unwrap().unwrap().connected);

        give(&db, id, "help.devfive.kr", now).await.unwrap();
        // The look at the old one ends only now.
        keep(&db, id, "status.devfive.kr", &own, false, false, now)
            .await
            .unwrap();
        let row = of_page(&db, id).await.unwrap().unwrap();
        assert_eq!(
            (row.domain.as_str(), row.connected),
            ("help.devfive.kr", false)
        );
        assert!(owner(&db, "status.devfive.kr").await.unwrap().is_none());

        take_away(&db, id).await.unwrap();
        keep(&db, id, "help.devfive.kr", &own, false, false, now)
            .await
            .unwrap();
        assert!(of_page(&db, id).await.unwrap().is_none());
    }
}
