//! The request headers of a monitor (요청 머리글, 인증): every value is sealed in the database, and
//! the secret ones (Authorization, Cookie, an API key…) are never sent back. They come as dots;
//! dots sent back mean the saved value (05-7: 저장됨 · 바꿀 때만 입력).

use std::collections::BTreeMap;

use base64::Engine;
use base64::engine::general_purpose::STANDARD as BASE64;
use serde_json::{Map, Value};

use crate::services::secrets::{self, Secret, Unreadable};

pub const DOTS: &str = "••••••••";

fn is_secret(name: &str) -> bool {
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

/// In the clear, for the check itself.
pub fn open(stored: Option<&Value>) -> Result<Option<Value>, Unreadable> {
    let mut out = Map::new();
    for (name, sealed) in entries(stored) {
        out.insert(name.clone(), secrets::open(Secret::Header, sealed)?.into());
    }
    Ok((!out.is_empty()).then_some(Value::Object(out)))
}

/// "Bearer s3cret" → "Bearer ••••••••": the form tells 인증 by the scheme.
fn dotted(value: &str) -> String {
    match value.split_once(' ') {
        Some((scheme @ ("Bearer" | "Basic"), _)) => format!("{scheme} {DOTS}"),
        _ => DOTS.to_string(),
    }
}

/// What the screens get, and the 아이디 of a 기본 인증.
pub fn shown(stored: Option<&Value>) -> (BTreeMap<String, String>, Option<String>) {
    let mut user = None;
    let headers = entries(stored)
        .map(|(name, sealed)| {
            let text = match secrets::open(Secret::Header, sealed) {
                Ok(value) if is_secret(name) => {
                    user = user.take().or_else(|| basic_user(&value));
                    dotted(&value)
                }
                Ok(value) => value,
                Err(Unreadable) => DOTS.to_string(),
            };
            (name.clone(), text)
        })
        .collect();
    (headers, user)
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
            secrets::seal(Secret::Header, value)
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

    #[test]
    fn a_value_of_another_key_is_dots_and_does_not_open() {
        let stored = json!({ "Accept": "enc:v1:AAAA" });
        assert_eq!(shown(Some(&stored)).0, typed("Accept", DOTS));
        assert_eq!(open(Some(&stored)), Err(Unreadable));
        assert_eq!((open(None), shown(None).0.len()), (Ok(None), 0));
    }
}
