//! What a 설정 파일 would do to a customer (FR-042, SCR-13-5-2). 확인 and 반영 both ask this, so what is
//! shown is what is done.

use std::collections::{BTreeSet, HashMap, HashSet};

use chrono::{DateTime, Utc};
use sea_orm::{ColumnTrait, ConnectionTrait, EntityTrait, QueryFilter, QueryOrder};
use serde::{Deserialize, Serialize};
use vespera::Schema;

use super::{Channel, ConfigFile, Maintenance, Monitor, Page, Shown};
use crate::auth::sha256_hex;
use crate::error::ApiError;
use crate::models::{customer, monitor, notification_channel, status_page};
use crate::routes::api::maintenances::{self, MaintenanceInput};
use crate::services::settings;

/// Lowercase letters, digits and hyphens, at most this many (SCR-08-1).
const SLUG_CHARS: usize = 40;

/// 같은 이름이 있을 때.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Schema)]
#[serde(rename_all = "camelCase")]
pub enum SameName {
    Skip,
    Overwrite,
}

/// One thing of the file, and the same one of the customer.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Fate {
    New,
    /// 덮어쓰기 changes it.
    Differs(i32),
    /// The same to the last value: nothing to do.
    Alike(i32),
    /// It has several of that name, or the file does: nobody knows which is which.
    Unclear(i32),
    /// A 점검 일정 that stays out, whatever is chosen.
    Out(Out),
}

impl Fate {
    /// The one the customer has, for what points at it.
    pub fn existing(self) -> Option<i32> {
        match self {
            Self::Differs(id) | Self::Alike(id) | Self::Unclear(id) => Some(id),
            Self::New | Self::Out(_) => None,
        }
    }
}

/// Why a 점검 일정 is not taken.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub enum Out {
    /// Its time has passed since the file was made.
    Over,
    /// The customer's own goes on right now: it is not changed under way.
    GoingOn,
    /// What it was for is deleted.
    NoTargets,
}

#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct Counts {
    pub added: usize,
    pub changed: usize,
    pub skipped: usize,
    /// 비밀 값 다시 넣기: of the added and the changed, those left with an empty one.
    pub secrets: usize,
}

#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct Totals {
    pub monitors: Counts,
    /// Of the added monitors: they come 일시 정지.
    pub paused: usize,
    pub channels: Counts,
    pub status_pages: Counts,
    pub maintenances: Counts,
    pub tags: Counts,
    /// A saved secret is replaced by one of the file: the window before 덮어쓰기 says so (13-5-6-2).
    pub replaces_secrets: bool,
}

/// "devfive → devfive-2": another customer has the address.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct Renamed {
    pub from: String,
    pub to: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub enum Of {
    Monitor,
    Channel,
    Maintenance,
}

/// "‘예약 API’ 1개는 같은 이름이 여러 개라 건너뜁니다".
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct UnclearName {
    pub of: Of,
    pub name: String,
    pub count: usize,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct LeftOut {
    pub title: String,
    pub why: Out,
}

/// By the order in the file.
#[derive(Debug, Default)]
pub struct Plan {
    pub tags: Vec<(String, bool)>,
    pub channels: Vec<Fate>,
    pub monitors: Vec<Fate>,
    /// With the address it gets.
    pub pages: Vec<(Fate, String)>,
    pub maintenances: Vec<Fate>,
    /// What the customer had when this was worked out.
    pub fingerprint: String,
    secrets: Secrets,
}

/// Which of the file's things would be left with an empty secret, and which replace a saved one.
#[derive(Debug, Default)]
struct Secrets {
    channels: Vec<(bool, bool)>,
    monitors: Vec<(bool, bool)>,
    pages: Vec<(bool, bool)>,
}

/// What the customer has, in the words of a file, its secrets opened.
struct Had {
    file: ConfigFile,
    /// Of its pages: 비공개 now.
    private: HashSet<String>,
}

/// Pairs each of the file with the same one of the customer.
fn pair<K: PartialEq>(
    of_file: &[K],
    had: &[(K, i32)],
    alike: impl Fn(usize, i32) -> bool,
) -> Vec<Fate> {
    of_file
        .iter()
        .enumerate()
        .map(|(i, key)| {
            let same: Vec<i32> = had
                .iter()
                .filter(|(k, _)| k == key)
                .map(|(_, id)| *id)
                .collect();
            let before = of_file[..i].iter().filter(|k| *k == key).count();
            // What uses one of several is tied to one of them: in their order, else the last.
            let id = same.get(before).or(same.last()).copied();
            let several = || same.len() > 1 || of_file.iter().filter(|k| *k == key).count() > 1;
            match id {
                None => Fate::New,
                Some(id) if several() => Fate::Unclear(id),
                Some(id) if alike(i, id) => Fate::Alike(id),
                Some(id) => Fate::Differs(id),
            }
        })
        .collect()
}

/// A secret the file has not: the saved one stays, so it makes no difference.
fn kept<T: PartialEq>(file: &Option<T>, had: &Option<T>) -> bool {
    file.is_none() || file == had
}

fn same_channel(file: &Channel, had: &Channel) -> bool {
    let works = match (&file.naver_works, &had.naver_works) {
        (Some(f), Some(h)) => {
            (&f.client_id, &f.service_account, &f.bot_id, &f.channel_id)
                == (&h.client_id, &h.service_account, &h.bot_id, &h.channel_id)
                && kept(&f.client_secret, &h.client_secret)
                && kept(&f.private_key, &h.private_key)
        }
        (f, h) => f.is_none() == h.is_none(),
    };
    // As many, and of the same names: a value the file has not stays.
    let headers = file.request_headers.len() + file.missing_headers.len()
        == had.request_headers.len() + had.missing_headers.len()
        && file
            .request_headers
            .iter()
            .all(|(name, value)| had.request_headers.get(name) == Some(value))
        && file
            .missing_headers
            .iter()
            .all(|h| channel_has(had, &h.header));
    file.is_default == had.is_default
        && file.email_to == had.email_to
        && headers
        && kept(&file.webhook_url, &had.webhook_url)
        && works
}

/// A header of a 웹훅 by its name in any case.
fn channel_has(c: &Channel, name: &str) -> bool {
    let missing = c.missing_headers.iter().map(|h| &h.header);
    c.request_headers
        .keys()
        .chain(missing)
        .any(|n| n.eq_ignore_ascii_case(name))
}

/// A header by its name in any case.
fn has_header(m: &Monitor, name: &str) -> bool {
    m.request_headers
        .keys()
        .any(|n| n.eq_ignore_ascii_case(name))
        || m.missing
            .iter()
            .any(|h| h.header.eq_ignore_ascii_case(name))
}

/// `channels`: those of the file's monitor, as the customer has them; None for a new one.
fn same_monitor(file: &Monitor, had: &Monitor, channels: &[Option<i32>]) -> bool {
    let set = |tags: &[String]| tags.iter().cloned().collect::<BTreeSet<_>>();
    let told: BTreeSet<Option<i32>> = channels.iter().copied().collect();
    let headers = file.request_headers.iter().all(|(name, value)| {
        had.request_headers
            .iter()
            .any(|(n, v)| n.eq_ignore_ascii_case(name) && v == value)
    }) && file.missing.iter().all(|m| has_header(had, &m.header))
        && had
            .request_headers
            .keys()
            .chain(had.missing.iter().map(|m| &m.header))
            .all(|name| has_header(file, name));
    // Everything else as one: a field added later is compared without being named here.
    let rest = |m: &Monitor| Monitor {
        id: 0,
        request_headers: Default::default(),
        missing: Vec::new(),
        tags: Vec::new(),
        channels: Vec::new(),
        paused: false,
        ..m.clone()
    };
    headers
        && set(&file.tags) == set(&had.tags)
        && told == had.channels.iter().map(|id| Some(*id)).collect()
        && rest(file) == rest(had)
}

/// `monitors`: as with `same_monitor`. 게시, 비공개 and the logo stay as they are, so they make no
/// difference; the password does only on a page that is 비공개 now.
fn same_page(file: &Page, had: &Page, monitors: &[Option<i32>]) -> bool {
    let shown = |list: &[Shown]| -> Vec<(Option<String>, Option<String>)> {
        list.iter()
            .map(|s| (s.display_name.clone(), s.group_name.clone()))
            .collect()
    };
    let language = |p: &Page| p.language.clone().unwrap_or_else(|| "ko".to_string());
    (
        &file.title,
        &file.description,
        &file.timezone,
        &file.footer,
        file.powered_by,
    ) == (
        &had.title,
        &had.description,
        &had.timezone,
        &had.footer,
        had.powered_by,
    ) && language(file) == language(had)
        && (!had.is_private || kept(&file.password_hash, &had.password_hash))
        && shown(&file.monitors) == shown(&had.monitors)
        && monitors
            .iter()
            .copied()
            .eq(had.monitors.iter().map(|s| Some(s.monitor)))
}

fn same_maintenance(
    file: &Maintenance,
    had: &Maintenance,
    monitors: &[Option<i32>],
    pages: &[&str],
) -> bool {
    let repeat = |m: &Maintenance| {
        m.repeat.clone().map(|mut r| {
            r.days.sort_unstable();
            r.days.dedup();
            r.skipped.sort_unstable();
            r
        })
    };
    let words = |list: &[String]| list.iter().cloned().collect::<BTreeSet<_>>();
    (
        &file.title,
        &file.description,
        &file.timezone,
        &file.starts,
        &file.ends,
    ) == (
        &had.title,
        &had.description,
        &had.timezone,
        &had.starts,
        &had.ends,
    ) && repeat(file) == repeat(had)
        && (file.notice_days, file.by_tag) == (had.notice_days, had.by_tag)
        && (!file.by_tag || words(&file.tags) == words(&had.tags))
        && (file.by_tag
            || monitors.iter().copied().collect::<BTreeSet<_>>()
                == had.monitors.iter().map(|id| Some(*id)).collect())
        && pages
            .iter()
            .map(|p| (*p).to_string())
            .collect::<BTreeSet<_>>()
            == words(&had.pages)
}

/// "devfive-2", its front cut to stay within the 40.
fn numbered(slug: &str, n: usize) -> String {
    let end = format!("-{n}");
    let front: String = slug.chars().take(SLUG_CHARS - end.len()).collect();
    format!("{}{end}", front.trim_end_matches('-'))
}

/// The address each page gets, and the customer's page that has it already. Another customer's page is
/// never touched; the "-2" of an earlier import is found again.
fn addresses(
    of_file: &[&str],
    owners: &HashMap<String, (i32, i32)>,
    customer_id: Option<i32>,
) -> Vec<(String, Option<i32>)> {
    let own = |slug: &str| {
        owners
            .get(slug)
            .map(|(id, owner)| (Some(*owner) == customer_id).then_some(*id))
    };
    let mut taken: HashSet<String> = of_file.iter().map(|s| (*s).to_string()).collect();
    of_file
        .iter()
        .map(|slug| match own(slug) {
            None => ((*slug).to_string(), None),
            Some(Some(id)) => ((*slug).to_string(), Some(id)),
            Some(None) => (2..)
                .map(|n| numbered(slug, n))
                .find_map(|slug| {
                    let id = match own(&slug) {
                        Some(None) => return None,
                        Some(id) => id,
                        None => None,
                    };
                    taken.insert(slug.clone()).then_some((slug, id))
                })
                .expect("there is always a next number"),
        })
        .collect()
}

pub fn maintenance_input(
    m: &Maintenance,
    customer_id: i32,
    monitor_ids: Vec<i32>,
    page_ids: Vec<i32>,
) -> MaintenanceInput {
    MaintenanceInput {
        customer_id,
        title: m.title.clone(),
        description: m.description.clone(),
        timezone: m.timezone.clone(),
        starts: m.starts.clone(),
        ends: m.ends.clone(),
        repeat: m.repeat.clone(),
        by_tag: m.by_tag,
        monitor_ids,
        tag_names: m.tags.clone(),
        page_ids,
        notice_days: m.notice_days,
    }
}

/// Every tag the file names, once.
fn tags_of(file: &ConfigFile) -> BTreeSet<String> {
    file.tags
        .iter()
        .chain(file.monitors.iter().flat_map(|m| &m.tags))
        .chain(
            file.maintenances
                .iter()
                .filter(|m| m.by_tag)
                .flat_map(|m| &m.tags),
        )
        .map(|t| t.trim().to_string())
        .filter(|t| !t.is_empty())
        .collect()
}

/// `target`: None for a new customer.
pub async fn plan<C: ConnectionTrait>(
    db: &C,
    file: &ConfigFile,
    target: Option<&customer::Model>,
    now: DateTime<Utc>,
) -> Result<Plan, ApiError> {
    let had = match target {
        Some(owner) => {
            let timezone = settings::timezone_of(db, Some(owner.id)).await?;
            let file = super::collect(db, owner, timezone, true, now).await?;
            let private = file
                .status_pages
                .iter()
                .filter(|p| p.is_private)
                .map(|p| p.slug.clone())
                .collect();
            Had { file, private }
        }
        None => Had {
            file: ConfigFile::none(),
            private: HashSet::new(),
        },
    };
    let owners: HashMap<String, (i32, i32)> = status_page::Entity::find()
        .all(db)
        .await?
        .into_iter()
        .map(|p| (p.slug, (p.id, p.customer_id)))
        .collect();

    let old = &had.file;
    let channel_of: HashMap<i32, &Channel> = old.channels.iter().map(|c| (c.id, c)).collect();
    let monitor_of: HashMap<i32, &Monitor> = old.monitors.iter().map(|m| (m.id, m)).collect();
    let key = |name: &str| name.trim().to_string();
    let channels = pair(
        &file
            .channels
            .iter()
            .map(|c| (key(&c.name), c.kind))
            .collect::<Vec<_>>(),
        &old.channels
            .iter()
            .map(|c| ((key(&c.name), c.kind), c.id))
            .collect::<Vec<_>>(),
        |i, id| same_channel(&file.channels[i], channel_of[&id]),
    );
    let channel_now: HashMap<i32, Option<i32>> = file
        .channels
        .iter()
        .zip(&channels)
        .map(|(c, fate)| (c.id, fate.existing()))
        .collect();
    let monitors = pair(
        &file
            .monitors
            .iter()
            .map(|m| (key(&m.name), m.kind.clone()))
            .collect::<Vec<_>>(),
        &old.monitors
            .iter()
            .map(|m| ((key(&m.name), m.kind.clone()), m.id))
            .collect::<Vec<_>>(),
        |i, id| {
            let told: Vec<_> = file.monitors[i]
                .channels
                .iter()
                .map(|c| channel_now[c])
                .collect();
            same_monitor(&file.monitors[i], monitor_of[&id], &told)
        },
    );
    let monitor_now: HashMap<i32, Option<i32>> = file
        .monitors
        .iter()
        .zip(&monitors)
        .map(|(m, fate)| (m.id, fate.existing()))
        .collect();
    let slugs: Vec<&str> = file.status_pages.iter().map(|p| p.slug.as_str()).collect();
    let addresses = addresses(&slugs, &owners, target.map(|c| c.id));
    let slug_now: HashMap<&str, &str> = slugs
        .iter()
        .copied()
        .zip(addresses.iter().map(|(slug, _)| slug.as_str()))
        .collect();
    let page_of: HashMap<&str, &Page> = old
        .status_pages
        .iter()
        .map(|p| (p.slug.as_str(), p))
        .collect();
    let pages: Vec<(Fate, String)> = file
        .status_pages
        .iter()
        .zip(&addresses)
        .map(|(p, (slug, id))| {
            let shown: Vec<_> = p.monitors.iter().map(|s| monitor_now[&s.monitor]).collect();
            let fate = match id {
                None => Fate::New,
                Some(id) if same_page(p, page_of[slug.as_str()], &shown) => Fate::Alike(*id),
                Some(id) => Fate::Differs(*id),
            };
            (fate, slug.clone())
        })
        .collect();

    // The customer's own by id: `collect` gives them in this order.
    let schedules = match target {
        Some(owner) => maintenances::to_come(db, owner.id, now).await?,
        None => Vec::new(),
    };
    let mut maintenances = pair(
        &file
            .maintenances
            .iter()
            .map(|m| key(&m.title))
            .collect::<Vec<_>>(),
        &schedules
            .iter()
            .map(|m| (key(&m.title), m.id))
            .collect::<Vec<_>>(),
        |i, id| {
            let m = &file.maintenances[i];
            let at = schedules
                .iter()
                .position(|s| s.id == id)
                .expect("one of them");
            let on: Vec<_> = m.monitors.iter().map(|id| monitor_now[id]).collect();
            let pages: Vec<_> = m.pages.iter().map(|p| slug_now[p.as_str()]).collect();
            same_maintenance(m, &old.maintenances[at], &on, &pages)
        },
    );
    for (m, fate) in file.maintenances.iter().zip(&mut maintenances) {
        let going = |id: i32| {
            schedules
                .iter()
                .any(|s| s.id == id && s.running_until.is_some())
        };
        if maintenances::is_over(&maintenance_input(m, 0, vec![], vec![]), now) {
            *fate = Fate::Out(Out::Over);
        } else if m.by_tag && m.tags.is_empty() || !m.by_tag && m.monitors.is_empty() {
            *fate = Fate::Out(Out::NoTargets);
        } else if matches!(*fate, Fate::Differs(id) if going(id)) {
            *fate = Fate::Out(Out::GoingOn);
        }
    }

    let secrets = Secrets {
        channels: file
            .channels
            .iter()
            .zip(&channels)
            .map(|(c, fate)| {
                let old = fate.existing().and_then(|id| channel_of.get(&id));
                let empty = c
                    .missing
                    .iter()
                    .any(|m| old.is_none_or(|o| o.missing.contains(m)))
                    || c.missing_headers.iter().any(|h| {
                        old.is_none_or(|o| {
                            !o.request_headers
                                .keys()
                                .any(|name| name.eq_ignore_ascii_case(&h.header))
                        })
                    });
                let brings = c.webhook_url.is_some()
                    || !c.request_headers.is_empty()
                    || c.naver_works
                        .as_ref()
                        .is_some_and(|w| w.client_secret.is_some() || w.private_key.is_some());
                (empty, brings)
            })
            .collect(),
        monitors: file
            .monitors
            .iter()
            .zip(&monitors)
            .map(|(m, fate)| {
                let old = fate.existing().and_then(|id| monitor_of.get(&id));
                let empty = m.missing.iter().any(|h| {
                    old.is_none_or(|o| {
                        !o.request_headers
                            .keys()
                            .any(|name| name.eq_ignore_ascii_case(&h.header))
                    })
                });
                let brings = m
                    .request_headers
                    .keys()
                    .any(|name| crate::services::headers::is_secret(name));
                (empty, brings)
            })
            .collect(),
        pages: file
            .status_pages
            .iter()
            .zip(&pages)
            .map(|(p, (fate, slug))| match fate {
                Fate::New => (p.is_private && p.password_hash.is_none(), false),
                _ => {
                    let private = had.private.contains(slug);
                    let empty = private
                        && p.password_hash.is_none()
                        && page_of[slug.as_str()].password_hash.is_none();
                    (empty, private && p.password_hash.is_some())
                }
            })
            .collect(),
    };
    let known: HashSet<&String> = old.tags.iter().collect();
    Ok(Plan {
        tags: tags_of(file)
            .into_iter()
            .map(|t| {
                let new = !known.contains(&t);
                (t, new)
            })
            .collect(),
        fingerprint: fingerprint(db, file, target, &had.file, &pages).await?,
        channels,
        monitors,
        pages,
        maintenances,
        secrets,
    })
}

/// Another one when anything that the file could change is another than before. Of a secret only its
/// sealed form goes in, which tells nothing.
async fn fingerprint<C: ConnectionTrait>(
    db: &C,
    file: &ConfigFile,
    target: Option<&customer::Model>,
    had: &ConfigFile,
    pages: &[(Fate, String)],
) -> Result<String, ApiError> {
    let mut plain = had.clone();
    for c in &mut plain.channels {
        c.webhook_url = None;
        c.request_headers.clear();
        c.naver_works = None;
    }
    for m in &mut plain.monitors {
        m.request_headers.clear();
        // Neither does an import look at it.
        m.paused = false;
    }
    let mut sealed: Vec<String> = Vec::new();
    if let Some(owner) = target {
        let channels = notification_channel::Entity::find()
            .filter(notification_channel::Column::CustomerId.eq(owner.id))
            .order_by_asc(notification_channel::Column::Id);
        sealed.extend(channels.all(db).await?.iter().map(|c| c.config.to_string()));
        let monitors = monitor::Entity::find()
            .filter(monitor::Column::CustomerId.eq(owner.id))
            .order_by_asc(monitor::Column::Id);
        for m in monitors.all(db).await? {
            sealed.extend(m.request_headers.map(|h| h.to_string()));
        }
    }
    let slugs: Vec<&String> = pages.iter().map(|(_, slug)| slug).collect();
    let text = serde_json::to_string(&(file, target.map(|c| c.id), &plain, sealed, slugs))
        .map_err(ApiError::internal)?;
    Ok(sha256_hex(&text))
}

impl Plan {
    fn counts(fates: impl Iterator<Item = (Fate, bool)>, how: SameName) -> Counts {
        let mut out = Counts::default();
        for (fate, empty) in fates {
            let done = match fate {
                Fate::New => {
                    out.added += 1;
                    true
                }
                Fate::Differs(_) if how == SameName::Overwrite => {
                    out.changed += 1;
                    true
                }
                _ => {
                    out.skipped += 1;
                    false
                }
            };
            out.secrets += usize::from(done && empty);
        }
        out
    }

    pub fn totals(&self, file: &ConfigFile, how: SameName) -> Totals {
        let with = |fates: &[Fate], secrets: &[(bool, bool)]| {
            let of = fates.iter().copied().zip(secrets.iter().map(|s| s.0));
            Self::counts(of, how)
        };
        let pages: Vec<Fate> = self.pages.iter().map(|(fate, _)| *fate).collect();
        let replaces = |fates: &[Fate], secrets: &[(bool, bool)]| {
            fates
                .iter()
                .zip(secrets)
                .any(|(fate, s)| matches!(fate, Fate::Differs(_)) && s.1)
        };
        let added = self.tags.iter().filter(|(_, new)| *new).count();
        Totals {
            monitors: with(&self.monitors, &self.secrets.monitors),
            paused: file
                .monitors
                .iter()
                .zip(&self.monitors)
                .filter(|(m, fate)| m.paused && **fate == Fate::New)
                .count(),
            channels: with(&self.channels, &self.secrets.channels),
            status_pages: with(&pages, &self.secrets.pages),
            maintenances: Self::counts(self.maintenances.iter().map(|f| (*f, false)), how),
            tags: Counts {
                added,
                skipped: self.tags.len() - added,
                ..Counts::default()
            },
            replaces_secrets: how == SameName::Overwrite
                && (replaces(&self.monitors, &self.secrets.monitors)
                    || replaces(&self.channels, &self.secrets.channels)
                    || replaces(&pages, &self.secrets.pages)),
        }
    }

    pub fn renamed(&self, file: &ConfigFile) -> Vec<Renamed> {
        file.status_pages
            .iter()
            .zip(&self.pages)
            // The "-2" of an earlier import is no news.
            .filter(|(p, (fate, slug))| *fate == Fate::New && p.slug != *slug)
            .map(|(p, (_, slug))| Renamed {
                from: p.slug.clone(),
                to: slug.clone(),
            })
            .collect()
    }

    pub fn unclear(&self, file: &ConfigFile) -> Vec<UnclearName> {
        let monitors = file.monitors.iter().map(|m| (Of::Monitor, &m.name));
        let channels = file.channels.iter().map(|c| (Of::Channel, &c.name));
        let schedules = file
            .maintenances
            .iter()
            .map(|m| (Of::Maintenance, &m.title));
        let mut out: Vec<UnclearName> = Vec::new();
        for ((of, name), fate) in monitors
            .zip(&self.monitors)
            .chain(channels.zip(&self.channels))
            .chain(schedules.zip(&self.maintenances))
        {
            if !matches!(fate, Fate::Unclear(_)) {
                continue;
            }
            let name = name.trim();
            match out.iter_mut().find(|u| u.of == of && u.name == name) {
                Some(u) => u.count += 1,
                None => out.push(UnclearName {
                    of,
                    name: name.to_string(),
                    count: 1,
                }),
            }
        }
        out
    }

    pub fn left_out(&self, file: &ConfigFile) -> Vec<LeftOut> {
        file.maintenances
            .iter()
            .zip(&self.maintenances)
            .filter_map(|(m, fate)| match fate {
                Fate::Out(why) => Some(LeftOut {
                    title: m.title.trim().to_string(),
                    why: *why,
                }),
                _ => None,
            })
            .collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use rstest::rstest;

    #[rstest]
    #[case::free("devfive", 1, "devfive", None)]
    #[case::own("mine", 1, "mine", Some(1))]
    #[case::of_another("theirs", 1, "theirs-3", None)]
    #[case::of_another_twice("again", 1, "again-2", Some(5))]
    #[case::a_new_customer_has_none("mine", 9, "mine-2", None)]
    fn an_address_of_another_customer_gets_a_number(
        #[case] slug: &str,
        #[case] customer_id: i32,
        #[case] gets: &str,
        #[case] page: Option<i32>,
    ) {
        let owners = HashMap::from(
            [
                ("mine", (1, 1)),
                ("theirs", (2, 2)),
                ("theirs-2", (3, 2)),
                ("again", (4, 2)),
                ("again-2", (5, 1)),
            ]
            .map(|(slug, of)| (slug.to_string(), of)),
        );
        let got = addresses(&[slug], &owners, Some(customer_id));
        assert_eq!(got, [(gets.to_string(), page)]);
    }

    #[test]
    fn a_number_stays_within_the_forty_and_apart_from_the_file() {
        let long = "a".repeat(38) + "-b";
        assert_eq!(numbered(&long, 2), "a".repeat(38) + "-2");
        assert_eq!(
            numbered(&("a".repeat(37) + "-bc"), 2),
            "a".repeat(37) + "-2"
        );
        let owners = HashMap::from([("a-b".to_string(), (1, 2))]);
        let got = addresses(&["a-b", "a-b-2"], &owners, Some(1));
        assert_eq!(got[0].0, "a-b-3");
        assert_eq!(got[1].0, "a-b-2");
    }

    #[test]
    fn several_of_one_name_are_unclear_and_still_found() {
        let fates = pair(
            &["a", "a", "b", "c", "d"],
            &[("a", 1), ("a", 2), ("b", 3), ("b", 4), ("c", 5)],
            |_, _| false,
        );
        assert_eq!(
            fates,
            [
                Fate::Unclear(1),
                Fate::Unclear(2),
                Fate::Unclear(3),
                Fate::Differs(5),
                Fate::New
            ]
        );
        // The file has two and the customer one.
        assert_eq!(
            pair(&["a", "a"], &[("a", 1)], |_, _| true),
            [Fate::Unclear(1); 2]
        );
        // It has none: both are new.
        assert_eq!(pair(&["a", "a"], &[], |_, _| true), [Fate::New; 2]);
    }
}
