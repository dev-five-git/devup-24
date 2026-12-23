//! A value the framework refuses, in the words of v1 (FR-041 공통 규칙): every error has a code and a
//! message in Korean that names what is wrong. What it said itself stays beside them, as before.

use serde_json::{Value, json};

use super::Op;

/// interval_seconds, as garde says it: the caller sent intervalSeconds.
fn as_sent(path: &str) -> String {
    let mut name = String::new();
    let mut up = false;
    for c in path.chars() {
        match c {
            '_' => up = true,
            c if up => {
                name.extend(c.to_uppercase());
                up = false;
            }
            c => name.push(c),
        }
    }
    name
}

const NO_OBJECT: &str = "요청 내용을 읽지 못했습니다. JSON 객체를 보내 주세요.";

/// A body that is none, or a query of the wrong type (?days=many).
pub(super) fn unread(query: bool) -> Value {
    let message = if query {
        "주소에 넣은 조건의 형식이 맞지 않습니다."
    } else {
        NO_OBJECT
    };
    json!({ "code": "invalid_input", "message": message })
}

/// `sent` is the value it is said of: a text is as long as its letters, a list as its things.
fn how(said: &str, sent: Option<&Value>) -> String {
    let after = |start: &str| said.strip_prefix(start).map(str::trim);
    let long = |n: &str| match (sent, n) {
        (Some(Value::Array(_) | Value::Object(_)), n) => format!("{n}개"),
        // Of the body of a request the bytes are counted.
        (_, "65536") => "64KB".to_string(),
        (_, n) => format!("{n}자"),
    };
    if said.starts_with("missing field") {
        return "꼭 넣어야 합니다".to_string();
    }
    if let Some(n) = after("length is lower than ") {
        return match n {
            "1" => "비워 둘 수 없습니다".to_string(),
            n => format!("{} 이상 넣어야 합니다", long(n)),
        };
    }
    if let Some(n) = after("length is greater than ") {
        return format!("{}까지 넣을 수 있습니다", long(n));
    }
    if let Some(n) = after("lower than ") {
        return format!("{n} 이상이어야 합니다");
    }
    if let Some(n) = after("greater than ") {
        return format!("{n} 이하여야 합니다");
    }
    // unknown variant `what`, expected one of `http`, `json` at line 1 column 29
    if let Some((_, names)) = said.split_once(", expected one of ") {
        let names: Vec<_> = names.split('`').skip(1).step_by(2).collect();
        return format!("{} 가운데 하나를 넣어 주세요", names.join(", "));
    }
    "형식이 맞지 않습니다".to_string()
}

/// The value a 점검 일정 is refused for, by the name the form has for it.
fn of_plan<'a>(code: &'a str, sent: &Value) -> Option<&'a str> {
    Some(match code {
        "title" | "timezone" | "starts" | "ends" => code,
        "days" => "repeat.days",
        "at" => "repeat.at",
        "until" => "repeat.until",
        "targets" if sent["byTag"] == true => "tagNames",
        "targets" => "monitorIds",
        _ => return None,
    })
}

/// What is refused, with the code and the message every other error has: the { errors: [{ path,
/// message }] } of the framework, and a 점검 일정, whose form has the name of the field for a code.
pub(super) fn told(op: &Op, sent: &[u8], mut answer: Value) -> Value {
    let sent: Value = serde_json::from_slice(sent).unwrap_or_default();
    if op.path.starts_with("/maintenances")
        && let Some(name) = answer["code"].as_str().and_then(|c| of_plan(c, &sent))
    {
        let message = answer["message"].as_str().unwrap_or_default();
        return json!({ "code": "invalid_input", "message": format!("{name}: {message}") });
    }
    let Some(errors) = answer.get("errors").and_then(Value::as_array) else {
        return answer;
    };
    let said: Vec<_> = errors
        .iter()
        .map(|e| {
            let message = e["message"].as_str().unwrap_or_default();
            match as_sent(e["path"].as_str().unwrap_or_default()) {
                path if path.is_empty() => NO_OBJECT.to_string(),
                path => {
                    let at = path.replace(['[', '.'], "/").replace(']', "");
                    format!("{path}: {}.", how(message, sent.pointer(&format!("/{at}"))))
                }
            }
        })
        .collect();
    let message = said.join(" ");
    if let Some(fields) = answer.as_object_mut() {
        fields
            .entry("code")
            .or_insert_with(|| json!("invalid_input"));
        fields.entry("message").or_insert_with(|| json!(message));
    }
    answer
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::v1::op_of;
    use rstest::rstest;
    use vespera::axum::http::Method;

    fn posts(path: &str) -> &'static Op {
        op_of(&Method::POST, path).ok().unwrap().0
    }

    #[rstest]
    #[case(
        "kind",
        "missing field `kind` at line 1 column 26",
        "kind: 꼭 넣어야 합니다."
    )]
    #[case("name", "length is lower than 1", "name: 비워 둘 수 없습니다.")]
    #[case("slug", "length is lower than 3", "slug: 3자 이상 넣어야 합니다.")]
    #[case(
        "name",
        "length is greater than 100",
        "name: 100자까지 넣을 수 있습니다."
    )]
    #[case(
        "monitors",
        "length is greater than 200",
        "monitors: 200개까지 넣을 수 있습니다."
    )]
    #[case(
        "monitors[0].display_name",
        "length is greater than 100",
        "monitors[0].displayName: 100자까지 넣을 수 있습니다."
    )]
    #[case(
        "request_headers",
        "length is greater than 50",
        "requestHeaders: 50개까지 넣을 수 있습니다."
    )]
    #[case(
        "request_body",
        "length is greater than 65536",
        "requestBody: 64KB까지 넣을 수 있습니다."
    )]
    #[case(
        "interval_seconds",
        "lower than 20",
        "intervalSeconds: 20 이상이어야 합니다."
    )]
    #[case("port", "greater than 65535", "port: 65535 이하여야 합니다.")]
    #[case(
        "kind",
        "unknown variant `what`, expected one of `http`, `json` at line 1 column 29",
        "kind: http, json 가운데 하나를 넣어 주세요."
    )]
    #[case(
        "name",
        "invalid type: integer `1`, expected a string",
        "name: 형식이 맞지 않습니다."
    )]
    #[case(
        "",
        "invalid length 1, expected struct MonitorInput",
        "요청 내용을 읽지 못했습니다. JSON 객체를 보내 주세요."
    )]
    fn says_what_is_wrong(#[case] path: &str, #[case] message: &str, #[case] says: &str) {
        let sent = json!({
            "name": "홈", "slug": "a", "monitors": [{ "displayName": "홈" }],
            "requestHeaders": { "a": "b" }, "requestBody": "c",
        })
        .to_string();
        let errors = json!([{ "path": path, "message": message }]);
        assert_eq!(
            told(
                posts("/monitors"),
                sent.as_bytes(),
                json!({ "errors": errors })
            ),
            json!({ "code": "invalid_input", "message": says, "errors": errors })
        );
    }

    #[rstest]
    #[case("ends", false, "ends")]
    #[case("until", false, "repeat.until")]
    #[case("days", false, "repeat.days")]
    #[case("at", false, "repeat.at")]
    #[case("targets", false, "monitorIds")]
    #[case("targets", true, "tagNames")]
    fn a_plan_has_the_code_of_the_others(
        #[case] code: &str,
        #[case] by_tag: bool,
        #[case] name: &str,
    ) {
        let sent = json!({ "byTag": by_tag }).to_string();
        let answer = json!({ "code": code, "message": "다시 골라 주세요" });
        assert_eq!(
            told(posts("/maintenances"), sent.as_bytes(), answer),
            json!({ "code": "invalid_input", "message": format!("{name}: 다시 골라 주세요") })
        );
    }

    #[test]
    fn leaves_the_words_of_a_route() {
        let one = json!({ "code": "maintenance_going_on", "message": "진행 중입니다" });
        assert_eq!(told(posts("/maintenances"), b"", one.clone()), one);
    }
}
