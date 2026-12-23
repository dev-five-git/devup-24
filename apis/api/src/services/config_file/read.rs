//! Reading a 설정 파일: YAML, and JSON as the part of YAML that it is. What is wrong is told with its line
//! (SCR-13-5-3), never with what stood there: it may be a secret.

use std::collections::HashSet;

use serde::Deserialize;
use vespera::axum::http::StatusCode;

use super::{ConfigFile, FORMAT};
use crate::error::ApiError;

pub const MAX_BYTES: usize = 5 * 1024 * 1024;
/// The file as text in JSON: every line end and quote of it takes two.
pub const MAX_BODY: usize = 2 * MAX_BYTES + 64 * 1024;
/// How deep [ and { may go. A file has seven; reading takes the longer the deeper it goes.
const MAX_OPEN: usize = 500;

pub fn refused(code: &str, message: impl Into<String>) -> ApiError {
    ApiError::new(StatusCode::UNPROCESSABLE_ENTITY, code, message)
}

fn unreadable(message: impl Into<String>) -> ApiError {
    refused("unreadable_file", message)
}

fn too_deep(text: &str) -> bool {
    let mut open = 0_usize;
    text.bytes().any(|b| {
        match b {
            b'[' | b'{' => open += 1,
            b']' | b'}' => open = open.saturating_sub(1),
            _ => {}
        }
        open > MAX_OPEN
    })
}

/// The name in `these`.
fn quoted(message: &str) -> &str {
    message.split('`').nth(1).unwrap_or_default()
}

/// "monitors[0].intervalSeconds: invalid type: string \"빠르게\", expected i32 at line 6 column 15" →
/// "6번째 줄 ‘intervalSeconds’ 값이 숫자가 아닙니다".
fn korean(message: &str, line: Option<usize>) -> String {
    let (path, what) = message
        .split_once(": ")
        .filter(|(path, _)| {
            path.bytes()
                .all(|b| b.is_ascii_alphanumeric() || b"_.[]-".contains(&b))
        })
        .unwrap_or(("", message));
    let line = |after: &str| line.map_or(String::new(), |n| format!("{n}번째 줄{after} "));
    let name = path.rsplit('.').next().unwrap_or_default();
    let name = name.split('[').next().unwrap_or_default();
    let value = if name.is_empty() {
        format!("{}값이", line("의"))
    } else {
        format!("{}‘{name}’ 값이", line(""))
    };
    if what.starts_with("missing field") {
        return format!(
            "{}‘{}’ 값이 없습니다",
            line("에서 시작하는 항목에"),
            quoted(what)
        );
    }
    if what.starts_with("unknown field") {
        return format!("{}모르는 이름이 있습니다: ‘{}’", line("에"), quoted(what));
    }
    if what.starts_with("duplicate") {
        return format!("{}같은 이름이 두 번 있습니다", line("에서 시작하는 항목에"));
    }
    if what.starts_with("unknown variant") {
        return format!("{value} 정해진 것 가운데 하나가 아닙니다");
    }
    if !what.starts_with("invalid") {
        return format!(
            "{}글을 읽지 못했습니다. 들여쓰기와 따옴표를 확인해 주세요",
            line("의")
        );
    }
    let expected = what.rsplit("expected ").next().unwrap_or_default();
    match expected.split(' ').next().unwrap_or_default() {
        "i32" | "u32" | "u8" => format!("{value} 숫자가 아닙니다"),
        "a" if expected.starts_with("a string") => {
            format!("{value} 글자가 아닙니다. 따옴표로 묶어 주세요")
        }
        "a" if expected.starts_with("a boolean") => {
            format!("{value} true나 false가 아닙니다")
        }
        "a" if expected.starts_with("a sequence") => format!("{value} 목록이 아닙니다"),
        _ => format!("{value} 맞지 않습니다"),
    }
}

fn parse<T: serde::de::DeserializeOwned>(text: &str) -> Result<T, ApiError> {
    yaml_serde::from_str(text)
        .map_err(|e| unreadable(korean(&e.to_string(), e.location().map(|l| l.line()))))
}

/// Everything that points at something finds it in the file.
fn whole(file: &ConfigFile) -> Result<(), ApiError> {
    let mut channels = HashSet::new();
    let mut monitors = HashSet::new();
    let mut slugs = HashSet::new();
    let twice = |what: &str| unreadable(format!("{what} 두 번 있습니다"));
    for c in &file.channels {
        if !channels.insert(c.id) {
            return Err(twice(&format!("알림 채널의 id {}번이", c.id)));
        }
    }
    for m in &file.monitors {
        if !monitors.insert(m.id) {
            return Err(twice(&format!("감시 대상의 id {}번이", m.id)));
        }
        if let Some(id) = m.channels.iter().find(|id| !channels.contains(id)) {
            return Err(unreadable(format!(
                "감시 대상 ‘{}’에 적힌 알림 채널 {id}번이 파일에 없습니다",
                m.name
            )));
        }
    }
    for p in &file.status_pages {
        if !slugs.insert(p.slug.as_str()) {
            return Err(twice(&format!("상태 페이지 주소 ‘{}’이", p.slug)));
        }
        if let Some(m) = p.monitors.iter().find(|m| !monitors.contains(&m.monitor)) {
            return Err(unreadable(format!(
                "상태 페이지 ‘{}’에 적힌 감시 대상 {}번이 파일에 없습니다",
                p.title, m.monitor
            )));
        }
    }
    for m in &file.maintenances {
        if let Some(id) = m.monitors.iter().find(|id| !monitors.contains(id)) {
            return Err(unreadable(format!(
                "점검 일정 ‘{}’에 적힌 감시 대상 {id}번이 파일에 없습니다",
                m.title
            )));
        }
        if let Some(slug) = m.pages.iter().find(|p| !slugs.contains(p.as_str())) {
            return Err(unreadable(format!(
                "점검 일정 ‘{}’에 적힌 상태 페이지 ‘{slug}’가 파일에 없습니다",
                m.title
            )));
        }
    }
    Ok(())
}

/// Whatever version of Devup24 made it: only the number of the format counts.
pub fn read(text: &str) -> Result<ConfigFile, ApiError> {
    #[derive(Deserialize)]
    struct Numbered {
        format: Option<u32>,
    }
    if text.len() > MAX_BYTES {
        return Err(refused("too_large", "5MB까지 올릴 수 있습니다"));
    }
    let not_one = || unreadable("Devup24에서 내보낸 설정 파일이 아닙니다");
    if text.trim().is_empty() || too_deep(text) {
        return Err(not_one());
    }
    // Some of a newer one may be unknown here, so the number is looked at first and alone.
    let number = match yaml_serde::from_str::<Numbered>(text) {
        Ok(numbered) => numbered.format.ok_or_else(not_one)?,
        // Only a word or a list: nothing with names in it.
        Err(e) if e.location().is_none_or(|l| l.line() == 1) && !text.contains("format") => {
            return Err(not_one());
        }
        Err(e) => {
            return Err(unreadable(korean(
                &e.to_string(),
                e.location().map(|l| l.line()),
            )));
        }
    };
    if number > FORMAT {
        return Err(refused(
            "newer_file",
            "더 새 버전의 Devup24에서 만든 파일입니다. 이 서버를 먼저 업데이트해 주세요.",
        ));
    }
    let file = parse(text)?;
    whole(&file)?;
    Ok(file)
}

#[cfg(test)]
mod tests {
    use super::*;
    use rstest::rstest;

    const HEAD: &str = "format: 1\ncustomer:\n  name: 데브파이브\n";
    const CHANNEL: &str = "channels:\n- id: 1\n  name: 메일\n  kind: email\n  emailTo: [a@b.kr]\n";
    const MONITOR: &str = "monitors:\n- id: 7\n  name: 예약 API\n  kind: http\n  target: https://a.kr\n  intervalSeconds: 60\n  timeoutSeconds: 10\n  failureThreshold: 3\n  recoveryThreshold: 1\n";

    #[test]
    fn a_file_with_only_what_it_must_have_is_read() {
        let file = read(&format!("{HEAD}{CHANNEL}{MONITOR}  channels: [1]\n")).unwrap();
        assert_eq!(file.monitors[0].channels, [1]);
        assert!(!file.monitors[0].paused && file.status_pages.is_empty());
        // A name of digits may stand without quotes, and keeps its zeros.
        let digits = MONITOR.replace("예약 API", "0012");
        let named = read(&format!("{HEAD}{digits}")).unwrap();
        assert_eq!(named.monitors[0].name, "0012");
        // The same as JSON.
        let json = serde_json::to_string(&file).unwrap();
        assert_eq!(read(&json).unwrap(), file);
    }

    #[rstest]
    #[case::not_a_number(format!("{HEAD}{}", MONITOR.replace("intervalSeconds: 60", "intervalSeconds: 빠르게")), "9번째 줄 ‘intervalSeconds’ 값이 숫자가 아닙니다")]
    #[case::a_list_for_a_name(format!("{HEAD}{}", MONITOR.replace("name: 예약 API", "name: [예약]")), "6번째 줄 ‘name’ 값이 글자가 아닙니다. 따옴표로 묶어 주세요")]
    #[case::yes_is_a_word(format!("{HEAD}{MONITOR}  paused: 네\n"), "13번째 줄 ‘paused’ 값이 true나 false가 아닙니다")]
    #[case::one_for_a_list(format!("{HEAD}{MONITOR}  tags: 운영\n"), "13번째 줄 ‘tags’ 값이 목록이 아닙니다")]
    #[case::unknown_kind(format!("{HEAD}{}", MONITOR.replace("kind: http", "kind: ftp")), "7번째 줄 ‘kind’ 값이 정해진 것 가운데 하나가 아닙니다")]
    #[case::left_out(format!("{HEAD}{}", MONITOR.replace("  timeoutSeconds: 10\n", "")), "5번째 줄에서 시작하는 항목에 ‘timeoutSeconds’ 값이 없습니다")]
    #[case::no_customer("format: 1\n".to_string(), "1번째 줄에서 시작하는 항목에 ‘customer’ 값이 없습니다")]
    #[case::unknown_name(format!("{HEAD}{MONITOR}  wat: 1\n"), "13번째 줄에 모르는 이름이 있습니다: ‘wat’")]
    #[case::twice(format!("{HEAD}{MONITOR}  name: 또\n"), "5번째 줄에서 시작하는 항목에 같은 이름이 두 번 있습니다")]
    #[case::cut_off(format!("{HEAD}{MONITOR}  tags: [운영\n"), "14번째 줄의 글을 읽지 못했습니다. 들여쓰기와 따옴표를 확인해 주세요")]
    #[case::no_such_channel(format!("{HEAD}{CHANNEL}{MONITOR}  channels: [2]\n"), "감시 대상 ‘예약 API’에 적힌 알림 채널 2번이 파일에 없습니다")]
    #[case::one_id_twice(format!("{HEAD}{CHANNEL}- id: 1\n  name: 둘\n  kind: email\n"), "알림 채널의 id 1번이 두 번 있습니다")]
    #[case::another_file("name: devup\nversion: 1\n".to_string(), "Devup24에서 내보낸 설정 파일이 아닙니다")]
    #[case::a_word("안녕".to_string(), "Devup24에서 내보낸 설정 파일이 아닙니다")]
    #[case::nothing(" \n".to_string(), "Devup24에서 내보낸 설정 파일이 아닙니다")]
    #[case::too_deep(format!("{HEAD}tags: {}", "[".repeat(1_000_000)), "Devup24에서 내보낸 설정 파일이 아닙니다")]
    fn what_is_wrong_is_told_with_its_line(#[case] text: String, #[case] says: &str) {
        let e = read(&text).unwrap_err();
        assert_eq!(
            (e.message.as_str(), e.code.as_str()),
            (says, "unreadable_file")
        );
    }

    #[test]
    fn only_the_number_of_the_format_counts() {
        let newer = read("format: 2\nsomething: new\n").unwrap_err();
        assert_eq!(newer.code, "newer_file");
        let made = format!("{HEAD}madeBy: Devup24 99.0.0\n");
        assert!(read(&made).is_ok());
        let large = read(&format!("{HEAD}# {}\n", "가".repeat(MAX_BYTES / 3))).unwrap_err();
        assert_eq!(large.code, "too_large");
    }
}
