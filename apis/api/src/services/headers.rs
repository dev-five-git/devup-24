//! The request headers of a monitor (요청 머리글, 인증): every value is sealed in the database, and
//! the secret ones (Authorization, Cookie, an API key…) are never sent back. They come as dots;
//! dots sent back mean the saved value (05-7: 저장됨 · 바꿀 때만 입력).

use std::collections::BTreeMap;

use base64::Engine;
use base64::engine::general_purpose::STANDARD as BASE64;
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use vespera::Schema;

use crate::models::monitor::{self, MonitorStatus};
use crate::services::secrets::{self, Secret, Unreadable};

pub const DOTS: &str = "••••••••";

pub fn is_secret(name: &str) -> bool {
    let name = name.to_lowercase();
    ["auth", "token", "key", "secret", "cookie", "password"]
        .iter()
        .any(|word| name.contains(word))
}

fn entries(stored: Option<&Value>) -> impl Iterator<Item = (&String, &str)> {
    stored
        .and_then(Value::as_object)
        .into_iter()
        .flatten()
        .filter_map(|(name, v)| Some((name, v.as_str()?)))
}

/// The 인증 방식 of an Authorization value and the rest. It is no secret and stays readable: with
/// another key the form can still say which box to fill (하린 2026-12-22).
fn scheme_of(value: &str) -> Option<(&str, &str)> {
    value
        .split_once(' ')
        .filter(|(scheme, _)| matches!(*scheme, "Bearer" | "Basic"))
}

pub fn is_sealed(stored: &str) -> bool {
    secrets::is_sealed(scheme_of(stored).map_or(stored, |(_, rest)| rest))
}

/// Left empty by a 설정 파일 (`secrets::EMPTY`).
pub fn is_empty(stored: &str) -> bool {
    secrets::is_empty(scheme_of(stored).map_or(stored, |(_, rest)| rest))
}

pub fn seal_value(value: &str) -> String {
    match scheme_of(value) {
        Some((scheme, rest)) => format!("{scheme} {}", secrets::seal(Secret::Header, rest)),
        None => secrets::seal(Secret::Header, value),
    }
}

pub fn open_value(stored: &str) -> Result<String, Unreadable> {
    match scheme_of(stored) {
        Some((scheme, rest)) => {
            secrets::open(Secret::Header, rest).map(|rest| format!("{scheme} {rest}"))
        }
        None => secrets::open(Secret::Header, stored),
    }
}

/// In the clear, for the check itself.
pub fn open(stored: Option<&Value>) -> Result<Option<Value>, Unreadable> {
    let mut out = Map::new();
    for (name, sealed) in entries(stored) {
        out.insert(name.clone(), open_value(sealed)?.into());
    }
    Ok((!out.is_empty()).then_some(Value::Object(out)))
}

/// What this key does not open and has to be typed again.
#[derive(Debug, Clone, Default, Serialize, Schema, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct LostHeaders {
    /// Of 인증: the token (bearer), or 아이디 and 비밀번호 (basic).
    pub auth: Option<LostAuth>,
    /// The names of the others.
    pub headers: Vec<String>,
    /// None of them was ever here: the 설정 파일 they came in had no secrets.
    pub empty: bool,
}

#[derive(Debug, Clone, Copy, Serialize, Schema, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum LostAuth {
    Bearer,
    Basic,
    /// An Authorization of another scheme.
    Unknown,
}

pub fn lost(stored: Option<&Value>) -> Option<LostHeaders> {
    let mut out = LostHeaders {
        empty: true,
        ..Default::default()
    };
    for (name, sealed) in entries(stored).filter(|(_, sealed)| open_value(sealed).is_err()) {
        out.empty &= is_empty(sealed);
        if name.eq_ignore_ascii_case("authorization") {
            out.auth = Some(match scheme_of(sealed) {
                Some(("Bearer", _)) => LostAuth::Bearer,
                Some(_) => LostAuth::Basic,
                None => LostAuth::Unknown,
            });
        } else {
            out.headers.push(name.clone());
        }
    }
    (out.auth.is_some() || !out.headers.is_empty()).then_some(out)
}

/// 확인 멈춤 (유진 2026-12-22): without its token a check would only say that the token is missing,
/// so there is none until it is typed again: no record, no 가용률, no alert. An outage going on
/// stays open. 일시 정지 goes before it.
pub fn stops_checks(m: &monitor::Model) -> bool {
    m.status != MonitorStatus::Paused && lost(m.request_headers.as_ref()).is_some()
}

/// "Bearer s3cret" → "Bearer ••••••••": the form tells 인증 by the scheme.
fn dotted(value: &str) -> String {
    match scheme_of(value) {
        Some((scheme, _)) => format!("{scheme} {DOTS}"),
        None => DOTS.to_string(),
    }
}

/// What the screens get, and the 아이디 of a 기본 인증.
pub fn shown(stored: Option<&Value>) -> (BTreeMap<String, String>, Option<String>) {
    let mut user = None;
    let headers = entries(stored)
        .map(|(name, sealed)| {
            let text = match open_value(sealed) {
                Ok(value) if is_secret(name) => {
                    user = user.take().or_else(|| basic_user(&value));
                    dotted(&value)
                }
                Ok(value) => value,
                // Nothing to keep: the form asks for it (`lost` says so).
                Err(Unreadable) => String::new(),
            };
            (name.clone(), text)
        })
        .collect();
    (headers, user)
}

/// Every value as dots, whatever its name: a 웹훅 says nothing of what it sends with (FR-025). One
/// that is lost is empty, for the form to ask for.
pub fn all_dotted(stored: Option<&Value>) -> BTreeMap<String, String> {
    entries(stored)
        .map(|(name, sealed)| {
            let text = open_value(sealed).map_or_else(|_| String::new(), |v| dotted(&v));
            (name.clone(), text)
        })
        .collect()
}

/// A header a 설정 파일 came without, as the form would send it: dots for what is saved.
pub fn as_dots(missing: &MissingHeader) -> String {
    match missing.scheme.as_deref() {
        Some(scheme @ ("Bearer" | "Basic")) => format!("{scheme} {DOTS}"),
        _ => DOTS.to_string(),
    }
}

/// As `seal`, but dots with nothing saved are left empty, to be asked for afterwards (FR-042).
pub fn seal_or_empty(
    typed: Option<&BTreeMap<String, String>>,
    saved: Option<&Value>,
) -> Option<Value> {
    let (dots, told): (BTreeMap<_, _>, BTreeMap<_, _>) = typed
        .into_iter()
        .flatten()
        .map(|(n, v)| (n.clone(), v.clone()))
        .partition(|(_, v)| v.ends_with(DOTS));
    let missing: Vec<_> = dots
        .into_iter()
        .map(|(header, value)| MissingHeader {
            header,
            scheme: scheme_of(&value).map(|(scheme, _)| scheme.to_string()),
        })
        .collect();
    from_file(&told, &missing, saved)
}

/// The headers for a 설정 파일 with every value a secret (웹훅).
pub fn all_for_file(
    stored: Option<&Value>,
    with_secrets: bool,
) -> (BTreeMap<String, String>, Vec<MissingHeader>) {
    let mut told = BTreeMap::new();
    let mut missing = Vec::new();
    for (name, sealed) in entries(stored) {
        match open_value(sealed) {
            Ok(value) if with_secrets => {
                told.insert(name.clone(), value);
            }
            _ => missing.push(MissingHeader {
                header: name.clone(),
                scheme: scheme_of(sealed).map(|(scheme, _)| scheme.to_string()),
            }),
        }
    }
    (told, missing)
}

/// A header whose value is not in a 설정 파일. The 인증 방식 is no secret: with it the form knows which
/// box to ask for.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct MissingHeader {
    pub header: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub scheme: Option<String>,
}

/// The headers for a 설정 파일, the secret ones only when asked for. One this key does not open is
/// missing either way.
pub fn for_file(
    stored: Option<&Value>,
    with_secrets: bool,
) -> (BTreeMap<String, String>, Vec<MissingHeader>) {
    let mut told = BTreeMap::new();
    let mut missing = Vec::new();
    for (name, sealed) in entries(stored) {
        match open_value(sealed) {
            Ok(value) if with_secrets || !is_secret(name) => {
                told.insert(name.clone(), value);
            }
            _ => missing.push(MissingHeader {
                header: name.clone(),
                scheme: scheme_of(sealed).map(|(scheme, _)| scheme.to_string()),
            }),
        }
    }
    (told, missing)
}

/// The headers of a 설정 파일, sealed. Those it came without stay as they are saved, and are left empty
/// where nothing is.
pub fn from_file(
    told: &BTreeMap<String, String>,
    missing: &[MissingHeader],
    saved: Option<&Value>,
) -> Option<Value> {
    let mut out = Map::new();
    for (name, value) in told {
        out.insert(name.clone(), seal_value(value).into());
    }
    for m in missing {
        let stored = entries(saved)
            .find(|(name, _)| name.eq_ignore_ascii_case(&m.header))
            .map(|(_, sealed)| sealed.to_string())
            .unwrap_or_else(|| match m.scheme.as_deref() {
                Some(scheme @ ("Bearer" | "Basic")) => format!("{scheme} {}", secrets::EMPTY),
                _ => secrets::EMPTY.to_string(),
            });
        out.insert(m.header.clone(), stored.into());
    }
    (!out.is_empty()).then_some(Value::Object(out))
}

fn basic_user(value: &str) -> Option<String> {
    let bytes = BASE64.decode(value.strip_prefix("Basic ")?).ok()?;
    let pair = String::from_utf8(bytes).ok()?;
    pair.split_once(':').map(|(user, _)| user.to_string())
}

/// What is typed, sealed for the database; dots stand for the saved value of the same name.
/// Err: dots with nothing saved (the name of the header).
pub fn seal(
    typed: Option<&BTreeMap<String, String>>,
    saved: Option<&Value>,
) -> Result<Option<Value>, String> {
    let mut out = Map::new();
    for (name, value) in typed.into_iter().flatten() {
        let stored = if value.ends_with(DOTS) {
            entries(saved)
                .find(|(n, _)| n.eq_ignore_ascii_case(name))
                .map(|(_, sealed)| sealed.to_string())
                .ok_or_else(|| name.clone())?
        } else {
            seal_value(value)
        };
        out.insert(name.clone(), stored.into());
    }
    Ok((!out.is_empty()).then_some(Value::Object(out)))
}

#[cfg(test)]
mod tests {
    use super::*;
    use rstest::rstest;
    use serde_json::json;

    fn typed(name: &str, value: &str) -> BTreeMap<String, String> {
        BTreeMap::from([(name.to_string(), value.to_string())])
    }

    #[rstest]
    #[case::bearer("Authorization", "Bearer s3cret", "Bearer ••••••••", None)]
    #[case::basic(
        "authorization",
        "Basic YWRtaW46czNjcmV0",
        "Basic ••••••••",
        Some("admin")
    )]
    #[case::basic_not_readable("Authorization", "Basic !!!", "Basic ••••••••", None)]
    #[case::another_scheme("Authorization", "Token s3cret", "••••••••", None)]
    #[case::api_key("X-Api-Key", "s3cret", "••••••••", None)]
    #[case::cookie("Cookie", "session=s3cret", "••••••••", None)]
    #[case::not_secret("Accept", "application/json", "application/json", None)]
    fn a_secret_header_is_shown_as_dots(
        #[case] name: &str,
        #[case] value: &str,
        #[case] seen: &str,
        #[case] user: Option<&str>,
    ) {
        let stored = seal(Some(&typed(name, value)), None).unwrap();
        assert!(!stored.clone().unwrap().to_string().contains(value));
        let (headers, auth_user) = shown(stored.as_ref());
        assert_eq!((headers[name].as_str(), auth_user.as_deref()), (seen, user));
        // The check sends what was typed.
        assert_eq!(open(stored.as_ref()), Ok(Some(json!({ name: value }))));
        // Saved again with the dots: the same.
        let again = seal(Some(&headers), stored.as_ref()).unwrap();
        assert_eq!(open(again.as_ref()), Ok(Some(json!({ name: value }))));
    }

    #[rstest]
    #[case::nothing_saved("Authorization", "Bearer ••••••••", None, Err("Authorization"))]
    #[case::another_name("X-Key", "••••••••", Some("Bearer old"), Err("X-Key"))]
    #[case::another_case(
        "authorization",
        "Bearer ••••••••",
        Some("Bearer old"),
        Ok("Bearer old")
    )]
    #[case::typed_new("Authorization", "Bearer new", Some("Bearer old"), Ok("Bearer new"))]
    fn dots_stand_for_the_saved_value(
        #[case] name: &str,
        #[case] value: &str,
        #[case] saved: Option<&str>,
        #[case] result: Result<&str, &str>,
    ) {
        let saved = saved.and_then(|v| seal(Some(&typed("Authorization", v)), None).unwrap());
        let sealed = seal(Some(&typed(name, value)), saved.as_ref());
        let sent = sealed.map(|s| open(s.as_ref()).unwrap().unwrap()[name].clone());
        assert_eq!(sent, result.map(Value::from).map_err(str::to_string));
    }

    #[rstest]
    #[case::token(json!({ "Authorization": "Bearer enc:v1:AAAA" }), Some(LostAuth::Bearer), &[])]
    #[case::password(json!({ "Authorization": "Basic enc:v1:AAAA" }), Some(LostAuth::Basic), &[])]
    #[case::another_scheme(json!({ "Authorization": "enc:v1:AAAA" }), Some(LostAuth::Unknown), &[])]
    #[case::header(json!({ "X-Api-Key": "enc:v1:AAAA", "Accept": "*/*" }), None, &["X-Api-Key"])]
    #[case::both(json!({ "authorization": "Bearer enc:v1:AAAA", "Cookie": "enc:v1:AAAA" }), Some(LostAuth::Bearer), &["Cookie"])]
    fn what_has_to_be_typed_again_is_named(
        #[case] stored: Value,
        #[case] auth: Option<LostAuth>,
        #[case] names: &[&str],
    ) {
        let lost = lost(Some(&stored)).unwrap();
        assert_eq!(
            (lost.auth, lost.headers.as_slice()),
            (
                auth,
                names
                    .iter()
                    .map(ToString::to_string)
                    .collect::<Vec<_>>()
                    .as_slice()
            )
        );
    }

    #[test]
    fn only_the_scheme_stays_readable() {
        let stored = seal(Some(&typed("Authorization", "Bearer s3cret")), None)
            .unwrap()
            .unwrap();
        let text = stored["Authorization"].as_str().unwrap();
        assert!(text.starts_with("Bearer enc:v1:") && !text.contains("s3cret"));
        assert_eq!(lost(Some(&stored)), None);
    }

    #[test]
    fn a_value_of_another_key_is_empty() {
        let stored = json!({ "Accept": "enc:v1:AAAA" });
        assert_eq!(shown(Some(&stored)).0, typed("Accept", ""));
        assert_eq!(open(Some(&stored)), Err(Unreadable));
        assert_eq!((open(None), shown(None).0.len()), (Ok(None), 0));
    }
}
