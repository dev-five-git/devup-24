//! The API 문서 (FR-041) held against the code. Its words are apps/front/src/lib/api-docs/words.json:
//! every address and value of /api/v1 is in them and nothing else is, each example is answered as it
//! says, and the OpenAPI file people download is the schemas of the code with these words in them.

use std::collections::{BTreeMap, BTreeSet};

use chrono::Utc;
use reqwest::Method;
use sea_orm::{ActiveModelTrait, ConnectionTrait, EntityTrait, Set};
use serde_json::{Map, Value, json};

use super::tests::Server;
use super::{ApiKeyRole, NOT_YET, OPS, Of, Op, Shape, monitor, of_page, tells_tags};
use crate::models::monitor::MonitorStatus;
use crate::models::{check_result, customer, incident, maintenance};

const FRONT: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../../apps/front");
const FILE: &str = "public/devup24-openapi.json";

fn read(path: &str) -> Value {
    serde_json::from_str(&std::fs::read_to_string(format!("{FRONT}/{path}")).unwrap()).unwrap()
}

fn list(v: &Value) -> impl Iterator<Item = &Value> {
    v.as_array().into_iter().flatten()
}

fn text(v: &Value) -> &str {
    v.as_str().unwrap_or_default()
}

/// "POST /monitors" and what the docs say of it.
fn told_ops(words: &Value) -> BTreeMap<String, (String, Value)> {
    list(&words["groups"])
        .flat_map(|g| {
            list(&g["ops"]).map(|o| {
                let name = format!("{} {}", text(&o["method"]), text(&o["path"]));
                (name, (text(&g["name"]).to_string(), o.clone()))
            })
        })
        .collect()
}

/// "uptime.h24 · d7 · d30" is three values.
fn each_name(name: &str) -> Vec<String> {
    let (at, first) = name.rsplit_once('.').unwrap_or(("", name));
    first
        .split(" · ")
        .map(|n| match at {
            "" => n.to_string(),
            at => format!("{at}.{n}"),
        })
        .collect()
}

/// The rows of a table by the value they are of; one of "checks의 값" is checks[].…
fn rows(parts: &Value) -> BTreeMap<String, Value> {
    let mut out = BTreeMap::new();
    for part in list(parts) {
        let within = text(&part["title"])
            .strip_suffix("의 값")
            .map(|n| format!("{n}[]."))
            .unwrap_or_default();
        for row in list(&part["rows"]) {
            for name in each_name(text(&row["name"])) {
                out.insert(format!("{within}{name}"), row.clone());
            }
        }
    }
    out
}

/// Only what the screens send or are told: v1 fills it in, or it is hidden still.
fn is_hidden(op: &Op, sent: bool, name: &str) -> bool {
    // stoppedAt: the step at which 네이버웍스 failed.
    matches!(name, "naverWorks" | "savedId" | "stoppedAt")
        || sent && name == "customerId"
        || of_page(op) && name == NOT_YET
        || op.shape == Shape::Quiet && name == "heartbeatPath"
}

/// The schemas of the code on their way into the file.
struct Made {
    spec: Value,
    ops: BTreeMap<String, (String, Value)>,
    schemas: BTreeMap<String, Value>,
    wrong: BTreeSet<String>,
}

/// What is being read: the table of one address, and whose words stand in for it.
struct Reading<'a> {
    op: &'a Op,
    sent: bool,
    own: BTreeMap<String, Value>,
    others: Vec<BTreeMap<String, Value>>,
    used: BTreeSet<String>,
}

impl Reading<'_> {
    fn row(&mut self, at: &str) -> Option<Value> {
        if let Some(row) = self.own.get(at) {
            self.used.insert(at.to_string());
            return Some(row.clone());
        }
        self.others.iter().find_map(|o| o.get(at).cloned())
    }
}

impl Made {
    fn new() -> Self {
        Self {
            spec: read("openapi.json"),
            ops: told_ops(&read("src/lib/api-docs/words.json")),
            schemas: BTreeMap::new(),
            wrong: BTreeSet::new(),
        }
    }

    /// A schema with the words of its values; the ones it refers to are put into the file.
    fn said(&mut self, r: &mut Reading, schema: &Value, at: &str, covered: &[String]) -> Value {
        if let Some(to) = schema["$ref"].as_str() {
            let name = to.rsplit('/').next().unwrap().to_string();
            let found = self.spec["components"]["schemas"][&name].clone();
            let made = self.said(r, &found, at, covered);
            // { id } of whatever was deleted, each in its own words.
            if name == "Deleted" {
                return made;
            }
            // A monitor has its 신호 주소 only when it is made.
            let name = match (r.op.path, &r.op.method) {
                ("/monitors", &Method::POST) if !r.sent && at.is_empty() => {
                    "MonitorMade".to_string()
                }
                _ => name,
            };
            let before = self.schemas.entry(name.clone()).or_insert(made.clone());
            if *before != made {
                self.wrong.insert(format!(
                    "{} {}: {name} is said in two ways",
                    r.op.method, r.op.path
                ));
            }
            return json!({ "$ref": format!("#/components/schemas/{name}") });
        }
        let mut out = Map::new();
        for (key, value) in schema.as_object().into_iter().flatten() {
            let made = match key.as_str() {
                // For the ones who write the code.
                "description" => continue,
                "enum" => list(value)
                    .filter(|v| **v != "naverWorks")
                    .cloned()
                    .collect(),
                "anyOf" | "oneOf" | "allOf" => {
                    list(value).map(|v| self.said(r, v, at, covered)).collect()
                }
                "items" => self.said(r, value, &format!("{at}[]"), covered),
                "required" => list(value)
                    .filter(|n| !is_hidden(r.op, r.sent, text(n)))
                    .map(|n| json!(self.name(r, text(n))))
                    .collect(),
                "properties" => self.properties(r, value, schema, at, covered),
                _ => value.clone(),
            };
            out.insert(key.clone(), made);
        }
        Value::Object(out)
    }

    fn name(&self, r: &Reading, name: &str) -> String {
        match (name, r.sent) {
            ("tags", false) if tells_tags(r.op) => "tagNames".to_string(),
            _ => name.to_string(),
        }
    }

    fn properties(
        &mut self,
        r: &mut Reading,
        properties: &Value,
        schema: &Value,
        at: &str,
        covered: &[String],
    ) -> Value {
        let mut out = Map::new();
        for (name, inner) in properties.as_object().unwrap() {
            if is_hidden(r.op, r.sent, name) {
                continue;
            }
            let name = self.name(r, name);
            let path = match at.trim_end_matches("[]") {
                "" => name.clone(),
                _ => format!("{at}.{name}"),
            };
            let row = r.row(&path);
            // Its words may name what is in it: "오래된 것부터 ok, checkedAt, …가 나옵니다".
            let within: Vec<String> = row
                .iter()
                .flat_map(|row| [text(&row["form"]), text(&row["means"])])
                .flat_map(|t| t.split(|c: char| !c.is_ascii_alphanumeric()))
                .map(str::to_string)
                .collect();
            let inside = [format!("{path}."), format!("{path}[].")];
            let known = std::iter::once(&r.own)
                .chain(&r.others)
                .flat_map(BTreeMap::keys)
                .any(|k| inside.iter().any(|i| k.starts_with(i)));
            let mut made = self.said(r, inner, &path, &within);
            match &row {
                Some(row) => {
                    made["description"] = row["means"].clone();
                    let needed = list(&schema["required"]).any(|n| *n == name.as_str());
                    // Needed by what else is sent, which the words say: target but for a batch job
                    // (명세 99:28262), starts and ends without a repeat.
                    let depends = matches!(path.as_str(), "target" | "starts" | "ends");
                    if r.sent && needed != (row["needed"] == true) && !depends {
                        self.wrong.insert(format!(
                            "{} {}: {path} is needed in the code: {needed}",
                            r.op.method, r.op.path
                        ));
                    }
                }
                None if known || covered.contains(&name) => {}
                None => {
                    self.wrong
                        .insert(format!("{} {}: no words of {path}", r.op.method, r.op.path));
                }
            }
            out.insert(name, made);
        }
        Value::Object(out)
    }

    fn table(&mut self, op: &Op, sent: bool, schema: &Value) -> Value {
        let (group, words) = self.ops[&format!("{} {}", op.method, op.path)].clone();
        let side = |sent: bool| if sent { "sends" } else { "tells" };
        let mut others = Vec::new();
        if !sent {
            // What is sent comes back, and an address that changes a thing tells of it as the one
            // that shows it does.
            for side in ["sends", "tells"] {
                others.extend(
                    self.ops
                        .values()
                        .filter(|(g, _)| *g == group)
                        .map(|(_, o)| rows(&o[side])),
                );
            }
            // The incident of an incident is one of the list, and its checks are those of a monitor.
            for (within, op) in [
                ("incident.", "GET /incidents"),
                ("checks[].", "GET /monitors/{id}/checks"),
            ] {
                let there = rows(&self.ops[op].1["tells"]).into_iter();
                others.push(
                    there
                        .map(|(n, row)| (format!("{within}{n}"), row))
                        .collect(),
                );
            }
        }
        let mut r = Reading {
            op,
            sent,
            own: rows(&words[side(sent)]),
            others,
            used: BTreeSet::new(),
        };
        let made = self.said(&mut r, schema, "", &[]);
        for name in r.own.keys().filter(|n| !r.used.contains(*n)) {
            self.wrong
                .insert(format!("{} {}: there is no {name}", op.method, op.path));
        }
        made
    }

    /// 보내는 조건, and what a list is paged by.
    fn asks(&mut self, op: &Op, route: &Value, words: &Value) -> Vec<Value> {
        let mut out = Vec::new();
        for (i, part) in op
            .path
            .split('/')
            .filter(|p| p.starts_with('{'))
            .enumerate()
        {
            let means = match (i, op.of) {
                (1, _) => "진행 상황 번호. updates의 id입니다.",
                (_, Of::Monitor) => "감시 번호",
                (_, Of::Incident) => "장애 번호",
                (_, Of::Channel) => "알림 채널 번호",
                (_, Of::Page) => "상태 페이지 번호",
                (_, Of::Notice) => "공지 번호",
                (_, Of::Maintenance) => "점검 일정 번호. 목록의 maintenanceId입니다.",
                (_, Of::Turn) => "한 번의 점검의 번호. 목록의 turnId입니다.",
                (_, Of::Key) => unreachable!("no id in the address"),
            };
            out.push(json!({
                "name": part.trim_matches(['{', '}']), "in": "path", "required": true,
                "description": means, "schema": { "type": "integer", "format": "int32" },
            }));
        }
        let mut wanted: BTreeMap<&str, &Value> = list(&words["asks"])
            .map(|a| (text(&a["name"]), a))
            .collect();
        // What v1 fills in or has its own words for.
        const OWN: [&str; 6] = ["customerId", "limit", "before", "page", "pageSize", "id"];
        for asked in list(&route["parameters"]) {
            let name = text(&asked["name"]);
            if OWN.contains(&name) || name == "update_id" {
                continue;
            }
            let Some(row) = wanted.remove(name) else {
                self.wrong
                    .insert(format!("{} {}: no words of ?{name}", op.method, op.path));
                continue;
            };
            let mut schema = asked["schema"].clone();
            if let Some(to) = schema.pointer("/anyOf/0/$ref").and_then(Value::as_str) {
                schema = self
                    .spec
                    .pointer(to.trim_start_matches('#'))
                    .unwrap()
                    .clone();
                schema.as_object_mut().unwrap().remove("description");
            }
            out.push(json!({
                "name": name, "in": "query", "description": row["means"], "schema": schema,
            }));
        }
        if let (Shape::ListOf(names), Some(row)) = (op.shape, wanted.remove("state")) {
            out.push(json!({
                "name": "state", "in": "query", "description": row["means"],
                "schema": { "type": "string", "enum": names, "default": names[0] },
            }));
        }
        for name in wanted.keys() {
            self.wrong
                .insert(format!("{} {}: there is no ?{name}", op.method, op.path));
        }
        if !matches!(op.shape, Shape::As | Shape::Quiet) {
            out.push(json!({
                "name": "limit", "in": "query", "description": "한 번에 받을 개수",
                "schema": { "type": "integer", "minimum": 1, "maximum": 100, "default": 100 },
            }));
            out.push(json!({
                "name": "cursor", "in": "query",
                "description": "앞 응답의 next를 그대로 넣으면 다음 쪽이 나옵니다.",
                "schema": { "type": "string" },
            }));
        }
        if op.method != Method::GET {
            out.push(json!({
                "name": "Idempotency-Key", "in": "header",
                "description": "겹치지 않는 값. 24시간 안에 같은 값으로 다시 보내면 한 번만 처리하고 처음과 \
                                같은 응답을 줍니다. 영문, 숫자, 기호로 100자까지입니다.",
                "schema": { "type": "string", "maxLength": 100 },
            }));
        }
        out
    }

    fn answers(&self, op: &Op, words: &Value, told: Value, rules: &Value) -> Value {
        let mut by_status: BTreeMap<u64, Vec<String>> = BTreeMap::new();
        let everywhere = |e: &&Value| {
            matches!(e["status"].as_u64(), Some(401 | 429 | 500))
                || e["status"] == 409 && op.method != Method::GET
        };
        for e in list(&words["errors"]).chain(list(&rules["errors"]).filter(everywhere)) {
            by_status
                .entry(e["status"].as_u64().unwrap())
                .or_default()
                .push(format!("{}: {}", text(&e["code"]), text(&e["means"])));
        }
        let mut out = Map::new();
        let mut ok = json!({ "schema": told });
        if words["example"]["whole"] == true {
            ok["example"] = words["example"]["told"].clone();
        }
        out.insert(
            "200".to_string(),
            json!({ "description": "처리했습니다.", "content": { "application/json": ok } }),
        );
        for (status, says) in by_status {
            let mut one = json!({
                "description": says.join("\n\n"),
                "content": { "application/json": { "schema": { "$ref": "#/components/schemas/Error" } } },
            });
            if status == 429 {
                one["headers"] = json!({ "Retry-After": {
                    "description": "다시 요청할 수 있을 때까지의 초",
                    "schema": { "type": "integer" },
                } });
            }
            out.insert(status.to_string(), one);
        }
        Value::Object(out)
    }

    fn file(mut self) -> (Value, BTreeSet<String>) {
        let words = read("src/lib/api-docs/words.json");
        let mut paths: BTreeMap<&str, Map<String, Value>> = BTreeMap::new();
        let spoken: BTreeSet<String> = self.ops.keys().cloned().collect();
        let there: BTreeSet<String> = OPS
            .iter()
            .map(|op| format!("{} {}", op.method, op.path))
            .collect();
        self.wrong.extend(
            spoken
                .symmetric_difference(&there)
                .map(|op| format!("{op}: only in the docs or only in the code")),
        );
        for op in &OPS {
            let name = format!("{} {}", op.method, op.path);
            let Some((group, said)) = self.ops.get(&name).cloned() else {
                continue;
            };
            let method = op.method.as_str().to_lowercase();
            let route = self.spec["paths"][op.to.replace("{n}", "{update_id}")][&method].clone();
            let json = "application/json";
            let told = &route["responses"]["200"]["content"][json]["schema"];
            let told = match op.shape {
                Shape::As | Shape::Quiet => self.table(op, false, told),
                shape => {
                    let one = match shape {
                        Shape::ListOf(names) => {
                            // upcoming, running and ended tell of the same values, some of them each.
                            let lists = text(&told["$ref"]).rsplit('/').next().unwrap();
                            let lists = &self.spec["components"]["schemas"][lists]["properties"];
                            let kinds: BTreeSet<_> = names
                                .iter()
                                .map(|n| lists[n]["items"].to_string())
                                .collect();
                            let kinds: Vec<Value> = kinds
                                .iter()
                                .map(|k| serde_json::from_str(k).unwrap())
                                .collect();
                            json!({ "anyOf": kinds })
                        }
                        Shape::Paged => {
                            let page = text(&told["$ref"]).rsplit('/').next().unwrap();
                            self.spec["components"]["schemas"][page]["properties"]["items"]["items"]
                                .clone()
                        }
                        _ => told["items"].clone(),
                    };
                    let one = self.table(op, false, &one);
                    json!({
                        "type": "object",
                        "properties": {
                            "items": { "type": "array", "items": one },
                            "next": {
                                "type": ["string", "null"],
                                "description": "다음 쪽을 부를 때 cursor에 넣을 값. 마지막이면 null입니다.",
                            },
                        },
                        "required": ["items", "next"],
                    })
                }
            };
            let mut about: Vec<&str> = list(&said["about"]).map(text).collect();
            if said["warn"].is_object() {
                about.insert(0, text(&said["warn"]["text"]));
                about.insert(0, text(&said["warn"]["title"]));
            }
            let mut made = json!({
                "operationId": op_id(op), "tags": [group], "summary": said["name"],
                "parameters": self.asks(op, &route, &said),
                "responses": self.answers(op, &said, told, &words["rules"]),
            });
            if !about.is_empty() {
                made["description"] = json!(about.join("\n\n"));
            }
            let body = &route["requestBody"]["content"][json]["schema"];
            if !body.is_null() {
                let schema = self.table(op, true, body);
                made["requestBody"] = json!({ "required": true, "content": { json: {
                    "schema": schema, "example": said["example"]["sends"],
                } } });
            }
            paths.entry(op.path).or_default().insert(method, made);
        }
        self.schemas.insert(
            "Error".to_string(),
            json!({
                "type": "object",
                "properties": {
                    "code": { "type": "string", "description": "프로그램에서 오류를 나누는 이름" },
                    "message": { "type": "string", "description": "사람에게 보여 줄 글" },
                },
                "required": ["code", "message"],
            }),
        );
        let tags: Vec<_> = list(&words["groups"])
            .map(|g| json!({ "name": g["name"], "description": g["about"] }))
            .collect();
        let file = json!({
            "openapi": "3.1.0",
            "info": {
                "title": "Devup24 API", "version": "1",
                "description": "다른 프로그램에서 Devup24를 쓰는 방법입니다. 시작하기와 공통 규칙은 관리 화면의 \
                                ‘API 문서’에 있습니다.",
                "license": { "name": "Apache-2.0", "identifier": "Apache-2.0" },
            },
            "servers": [{
                "url": "{address}/api/v1",
                "variables": { "address": {
                    "default": "https://monitor.example.com",
                    "description": "Devup24의 외부 접속 주소",
                } },
            }],
            "security": [{ "apiKey": [] }],
            "tags": tags,
            "paths": paths,
            "components": {
                "schemas": self.schemas,
                "securitySchemes": { "apiKey": {
                    "type": "http", "scheme": "bearer",
                    "description": "관리 화면의 ‘API 키’에서 발급한 키. 보는 것 말고는 ‘편집’ 키가 필요합니다.",
                } },
            },
        });
        (file, self.wrong)
    }
}

/// getMonitorsIdChecks.
fn op_id(op: &Op) -> String {
    let mut id = op.method.as_str().to_lowercase();
    for word in op
        .path
        .split(['/', '-', '{', '}'])
        .filter(|w| !w.is_empty())
    {
        id += &word[..1].to_uppercase();
        id += &word[1..];
    }
    id
}

/// 문서에 없는 v1 주소가 있으면 자동 검사가 실패해야 합니다 (FR-041), and so does a value without words or
/// words without a value.
#[test]
fn the_docs_and_the_code_say_the_same() {
    let (file, wrong) = Made::new().file();
    assert!(wrong.is_empty(), "{wrong:#?}");
    let path = format!("{FRONT}/{FILE}");
    if std::env::var("V1_DOCS").as_deref() == Ok("write") {
        let text = serde_json::to_string_pretty(&file).unwrap() + "\n";
        std::fs::write(&path, text).unwrap();
    }
    assert!(
        read(FILE) == file,
        "{FILE} is old: V1_DOCS=write cargo test the_docs_and_the_code writes it"
    );
}

/// 웹훅으로 받는 내용 (SCR-14-4): the values and the events are those a webhook is sent, and each has words.
#[tokio::test]
async fn the_docs_say_what_a_webhook_is_sent() {
    use crate::notify::webhook::{About, EVENTS, payload};
    use crate::notify::{Alert, AlertKind};
    use crate::services::summaries::testing;
    let words = read("src/lib/api-docs/webhook.json");
    let names =
        |v: &Value| -> Vec<String> { list(v).map(|r| text(&r["name"]).to_string()).collect() };
    assert_eq!(names(&words["events"]), EVENTS);
    // "id, name" of customer, and incident.cause in a row of its own.
    let mut told: BTreeSet<String> = BTreeSet::new();
    for row in list(&words["values"]) {
        let (name, form) = (text(&row["name"]), text(&row["form"]));
        told.insert(name.to_string());
        for inner in form.split(", ").filter(|_| form.is_ascii()) {
            told.insert(format!("{name}.{inner}"));
        }
    }
    told.extend(["event", "links.incident", "links.statusPage"].map(str::to_string));
    let mut sent = BTreeSet::new();
    let db = testing::db().await;
    let monitor = testing::monitor(&db).await;
    let now = Utc::now();
    let row = incident::ActiveModel {
        monitor_id: Set(monitor.id),
        started_at: Set(now.fixed_offset()),
        cause: Set(Some("응답 코드 503".to_string())),
        ..Default::default()
    };
    let incident = row.insert(&db).await.unwrap();
    let about = About {
        customer: customer::Entity::find().one(&db).await.unwrap().unwrap(),
        monitor: Some(monitor.clone()),
        incident_link: Some("https://a.kr/incidents/1".to_string()),
        page_link: None,
        incident: Some(incident),
    };
    let alert = Alert::for_monitor(AlertKind::Down, &monitor, None, None);
    let real = payload(&alert, 1, "[장애] 요약 시험 · 야간 백업", &about, now);
    for (name, value) in real.as_object().unwrap() {
        sent.insert(name.clone());
        sent.extend(
            value
                .as_object()
                .into_iter()
                .flatten()
                .map(|(n, _)| format!("{name}.{n}")),
        );
    }
    assert_eq!(told, sent);
    // The example has them all, each of the kind it is sent as.
    fn alike(example: &Value, real: &Value, at: &str) {
        match (example, real) {
            (Value::Object(e), Value::Object(r)) => {
                assert_eq!(
                    e.keys().collect::<Vec<_>>(),
                    r.keys().collect::<Vec<_>>(),
                    "{at}"
                );
                for (name, value) in e {
                    alike(value, &r[name], &format!("{at}.{name}"));
                }
            }
            (Value::Null, _) | (_, Value::Null) => {}
            _ => assert_eq!(
                std::mem::discriminant(example),
                std::mem::discriminant(real),
                "{at}"
            ),
        }
    }
    alike(&words["sample"], &real, "");
}

/// Values that are not the same twice.
const MOVES: [&str; 2] = ["durationSeconds", "customerId"];
/// The first customer of the server is another one.
const MOVES_TOO: &str = "GET /customers.items.id";

/// What the example says is in the answer. Some values of an answer are left out unless it is whole.
fn is_like(example: &Value, real: &Value, whole: bool, at: &str) {
    let name = at.rsplit('.').next().unwrap_or_default();
    match (example, real) {
        (Value::Object(e), Value::Object(r)) => {
            for (name, value) in e {
                let found = r
                    .get(name)
                    .unwrap_or_else(|| panic!("{at}.{name} is not told"));
                is_like(value, found, whole, &format!("{at}.{name}"));
            }
            if whole {
                assert_eq!(e.len(), r.len(), "{at} is not whole: {real}");
            }
        }
        (Value::Array(e), Value::Array(r)) => {
            for (i, one) in e.iter().enumerate() {
                let same = r
                    .iter()
                    .find(|o| one["id"].is_i64() && o["id"] == one["id"]);
                let found = same
                    .or(r.get(i))
                    .unwrap_or_else(|| panic!("{at}[{i}] is not told: {real}"));
                is_like(one, found, whole, at);
            }
        }
        (Value::String(_), Value::String(r)) if name.ends_with("At") => {
            assert!(chrono::DateTime::parse_from_rfc3339(r).is_ok(), "{at}: {r}");
        }
        (Value::Number(_), Value::Number(_)) if MOVES.contains(&name) || at == MOVES_TOO => {}
        _ => assert_eq!(example, real, "{at}"),
    }
}

/// The server with what the examples speak of, by the same ids.
struct Story {
    server: Server,
    key: String,
    ops: BTreeMap<String, (String, Value)>,
    done: BTreeSet<String>,
}

impl Story {
    /// The next one made in the table has this id.
    async fn next(&self, table: &str, id: i32) {
        let db = &self.server.state.db;
        for sql in [
            format!("DELETE FROM sqlite_sequence WHERE name = '{table}'"),
            format!("INSERT INTO sqlite_sequence (name, seq) VALUES ('{table}', {id} - 1)"),
        ] {
            db.execute_unprepared(&sql).await.unwrap();
        }
    }

    async fn asks(&self, method: Method, path: &str, sends: Option<Value>) -> Value {
        let path = format!("/api/v1{path}");
        let (status, told, _) = self
            .server
            .send(&self.key, method.clone(), &path, sends, None)
            .await;
        assert_eq!(status, 200, "{method} {path}: {told}");
        told
    }

    /// Sends the example of an address and holds the answer against it.
    async fn tries(&mut self, op: &str) {
        let example = self.ops[op].1["example"].to_string();
        // A day to come, whenever this is run.
        let soon = (Utc::now() + chrono::Duration::days(4)).format("%Y-%m-%d");
        let example: Value =
            serde_json::from_str(&example.replace("2026-12-27", &soon.to_string())).unwrap();
        let (method, own) = op.split_once(' ').unwrap();
        let path = example["path"].as_str().unwrap_or(own);
        let sends = example.get("sends").cloned();
        let told = self.asks(method.parse().unwrap(), path, sends).await;
        is_like(&example["told"], &told, example["whole"] == true, op);
        self.done.insert(op.to_string());
    }

    async fn is_up(&self, id: i32) {
        monitor::ActiveModel {
            id: Set(id),
            status: Set(MonitorStatus::Up),
            ..Default::default()
        }
        .update(&self.server.state.db)
        .await
        .unwrap();
    }
}

/// 시작 안내대로 따라 하면 첫 감시가 만들어지고 결과가 조회된다 (FR-041), and every other example as well.
#[tokio::test]
async fn every_example_is_answered_as_it_says() {
    let server = Server::start().await;
    let key = server.key(ApiKeyRole::Edit, |_| {}).await;
    let ops = told_ops(&read("src/lib/api-docs/words.json"));
    let mut s = Story {
        server,
        key,
        ops,
        done: BTreeSet::new(),
    };
    let db = s.server.state.db.clone();
    monitor::Entity::delete_by_id(s.server.theirs)
        .exec(&db)
        .await
        .unwrap();
    customer::ActiveModel {
        id: Set(s.server.own),
        name: Set("가나다 복지관".to_string()),
        ..Default::default()
    }
    .update(&db)
    .await
    .unwrap();

    s.next("monitor", 1).await;
    s.tries("POST /monitors").await;
    let first = s.ops["POST /monitors"].1["example"]["sends"].clone();
    s.next("monitor", 3).await;
    s.asks(Method::POST, "/monitors", Some(first.clone())).await;
    s.next("notification_channel", 2).await;
    let room = json!({
        "name": "운영방", "kind": "slack", "isDefault": true,
        "webhookUrl": "https://hooks.slack.com/services/T03K9/B000/XXXXabcd",
    });
    s.asks(Method::POST, "/channels", Some(room)).await;
    let mut linked = first;
    linked["tagNames"] = json!(["운영"]);
    linked["channelIds"] = json!([2]);
    s.asks(Method::PUT, "/monitors/1", Some(linked)).await;
    s.is_up(1).await;
    check_result::ActiveModel {
        monitor_id: Set(1),
        checked_at: Set(Utc::now().fixed_offset()),
        ok: Set(true),
        latency_ms: Set(Some(182)),
        status_code: Set(Some(200)),
        message: Set(Some("응답 코드 200".to_string())),
        ..Default::default()
    }
    .insert(&db)
    .await
    .unwrap();
    for op in [
        "GET /monitors",
        "GET /monitors/{id}",
        "GET /monitors/{id}/checks",
        "GET /tags",
        "GET /channels",
        "PUT /monitors/{id}",
        "POST /monitors/{id}/pause",
        "POST /monitors/{id}/resume",
    ] {
        s.tries(op).await;
    }
    s.is_up(1).await;

    s.next("incident", 12).await;
    incident::ActiveModel {
        monitor_id: Set(3),
        started_at: Set(Utc::now().fixed_offset()),
        cause: Set(Some("응답 코드 503".to_string())),
        ..Default::default()
    }
    .insert(&db)
    .await
    .unwrap();
    for op in [
        "GET /incidents",
        "GET /incidents/{id}",
        "PUT /incidents/{id}/note",
    ] {
        s.tries(op).await;
    }
    for op in [
        "POST /channels",
        "PUT /channels/{id}",
        "DELETE /channels/{id}",
    ] {
        s.tries(op).await;
    }
    for op in [
        "POST /status-pages",
        "GET /status-pages",
        "GET /status-pages/{id}",
        "PUT /status-pages/{id}",
        "GET /customers",
    ] {
        s.tries(op).await;
    }
    for op in [
        "GET /status-pages/{id}/notices",
        "PUT /notices/{id}",
        "POST /notices/{id}/updates",
        "PUT /notices/{id}/updates/{n}",
    ] {
        s.next("status_notice", 5).await;
        s.next("status_notice_update", 9).await;
        s.tries("POST /status-pages/{id}/notices").await;
        s.tries(op).await;
        s.tries("DELETE /notices/{id}").await;
    }

    s.next("maintenance", 4).await;
    s.next("maintenance_turn", 7).await;
    let mut going = s.ops["POST /maintenances"].1["example"]["sends"].clone();
    going["starts"] = json!("2026-01-02T03:00");
    going["ends"] = json!("2090-01-02T05:00");
    s.asks(Method::POST, "/maintenances", Some(going)).await;
    for op in [
        "GET /maintenances",
        "POST /maintenances/turns/{id}/extend",
        "POST /maintenances/turns/{id}/end",
    ] {
        s.tries(op).await;
    }
    maintenance::Entity::delete_by_id(4)
        .exec(&db)
        .await
        .unwrap();
    s.next("maintenance", 4).await;
    for op in [
        "POST /maintenances",
        "GET /maintenances/{id}",
        "PUT /maintenances/{id}",
        "DELETE /maintenances/{id}",
        "DELETE /status-pages/{id}",
        "DELETE /monitors/{id}",
    ] {
        s.tries(op).await;
    }

    // It would send to Slack: what it says then is held in notify/failure.rs.
    s.done.insert("POST /channels/{id}/test".to_string());
    assert_eq!(s.done, s.ops.keys().cloned().collect());
}

/// The errors of 공통 규칙, as they are told.
#[tokio::test]
async fn the_common_errors_are_as_they_say() {
    let server = Server::start().await;
    let key = server.key(ApiKeyRole::Edit, |_| {}).await;
    let reads = server.key(ApiKeyRole::Read, |_| {}).await;
    let rules = read("src/lib/api-docs/words.json")["rules"].clone();
    let codes: BTreeMap<u64, &str> = list(&rules["errors"])
        .map(|e| (e["status"].as_u64().unwrap(), text(&e["code"])))
        .collect();
    let send = async |key: &str, method: Method, path: &str, body: Option<Value>| {
        let path = format!("/api/v1{path}");
        let (status, told, _) = server.send(key, method, &path, body, None).await;
        assert_eq!(
            Some(&text(&told["code"])),
            codes.get(&status.into()),
            "{told}"
        );
        (status, told)
    };
    let wrong = json!({ "name": "" });
    assert_eq!(send("d24_none", Method::GET, "/tags", None).await.0, 401);
    assert_eq!(send(&key, Method::GET, "/settings", None).await.0, 404);
    assert_eq!(send(&key, Method::DELETE, "/tags", None).await.0, 405);
    // One that lacks a value, one that is no object, and none at all.
    for body in [Some(wrong.clone()), Some(json!([1])), None] {
        let (status, told) = send(&key, Method::POST, "/monitors", body).await;
        assert_eq!(status, 422, "{told}");
        let says = text(&told["message"]);
        assert!(
            says.contains("kind: 꼭") || says.contains("JSON 객체"),
            "{says}"
        );
    }
    // A 점검 일정 says it by the name of the field on the screens; a list is as long as its things.
    let words = read("src/lib/api-docs/words.json");
    let plan = told_ops(&words)["POST /maintenances"].1["example"]["sends"].clone();
    let mut ends_first = plan.clone();
    ends_first["starts"] = json!("2090-01-02T05:00");
    ends_first["ends"] = json!("2090-01-02T03:00");
    let mut long = plan;
    long["title"] = json!("가".repeat(101));
    long["pageIds"] = json!(vec![1; 201]);
    for (body, says) in [
        (ends_first, "ends: 끝은 시작보다 뒤여야 합니다"),
        (
            long,
            "pageIds: 200개까지 넣을 수 있습니다. title: 100자까지 넣을 수 있습니다.",
        ),
    ] {
        let (status, told) = send(&key, Method::POST, "/maintenances", Some(body)).await;
        assert_eq!((status, text(&told["message"])), (422, says), "{told}");
    }
    let (status, told) = send(&key, Method::GET, "/incidents?days=many", None).await;
    assert_eq!(status, 422);
    assert!(text(&told["message"]).contains("조건"), "{told}");
    let big = json!({ "name": "가".repeat(400_000) });
    assert_eq!(
        send(&key, Method::POST, "/monitors", Some(big)).await.0,
        413
    );
    let (status, told) = send(&reads, Method::POST, "/monitors", Some(wrong)).await;
    assert_eq!((status, &told), (403, &rules["forbidden"]));

    // 빠진 값: the message of the example, word for word.
    let hook = "https://wh.jandi.com/connect-api/webhook/123456/abcdef";
    let room = json!({ "name": "운영방", "kind": "jandi", "webhookUrl": hook });
    let (_, room) = server.post(&key, "/api/v1/channels", room).await;
    let mut body =
        read("src/lib/api-docs/words.json")["groups"][0]["ops"][1]["example"]["sends"].clone();
    body["channelIds"] = json!([room["id"]]);
    body["keyword"] = json!("정상");
    let (_, made) = server.post(&key, "/api/v1/monitors", body.clone()).await;
    for name in ["channelIds", "keyword"] {
        body.as_object_mut().unwrap().remove(name);
    }
    let at = format!("/monitors/{}", made["id"]);
    let (status, told) = send(&key, Method::PUT, &at, Some(body)).await;
    assert_eq!((status, &told), (422, &rules["leftOut"]));
}
