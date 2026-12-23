//! 설정 파일 내보내기 and 가져오기 (FR-042, SCR-13-5). Only the session of an admin opens this, as with API 키.

use chrono::Utc;
use chrono_tz::Tz;
use garde::Validate;
use sea_orm::{ConnectionTrait, EntityTrait, TransactionTrait};
use serde::{Deserialize, Serialize};
use vespera::Schema;
use vespera::Validated;
use vespera::axum::extract::State;
use vespera::axum::http::HeaderMap;
use vespera::axum::{Extension, Json};

use crate::auth::{self, CurrentAdmin};
use crate::error::{ApiError, ApiResult};
use crate::models::config_event::ConfigEventKind;
use crate::models::customer;
use crate::routes::api::auth::{Wrong, ensure_unlocked, refuse};
use crate::routes::api::customers::{self, CustomerInput};
use crate::routes::api::maintenances;
use crate::routes::api::two_factor::account;
use crate::services::config_file::apply::{Named, apply};
use crate::services::config_file::plan::{
    Counts, LeftOut, Renamed, SameName, Totals, UnclearName, plan,
};
use crate::services::config_file::{self, ConfigFile};
use crate::services::{login_log, settings};
use crate::utils::AppState;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, Schema)]
#[serde(rename_all = "camelCase")]
pub enum FileFormat {
    Yaml,
    Json,
}

#[derive(Debug, Deserialize, Schema, Validate)]
#[serde(rename_all = "camelCase")]
pub struct ExportInput {
    #[garde(skip)]
    pub customer_id: i32,
    #[garde(skip)]
    pub format: FileFormat,
    /// 비밀 값도 넣기: only with the admin's password.
    #[serde(default)]
    #[garde(skip)]
    pub secrets: bool,
    #[garde(length(chars, max = 128))]
    pub password: Option<String>,
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct ExportedFile {
    /// "devup24-데브파이브(사내)-20261223.yaml"; with secrets it ends in "-secrets".
    pub name: String,
    pub content: String,
}

/// Wrong passwords count towards the lock of the login, so a stolen session cannot try them without
/// end (13-5-4-2).
#[vespera::route(post, path = "/export", tags = ["config-file"], error_status = [401, 404, 422, 423, 429])]
pub async fn send_out(
    State(state): State<AppState>,
    Extension(admin): Extension<CurrentAdmin>,
    headers: HeaderMap,
    Validated(Json(req)): Validated<Json<ExportInput>>,
) -> ApiResult<ExportedFile> {
    if req.secrets {
        let user = account(&state, &admin).await?;
        ensure_unlocked(&user)?;
        let password = req.password.as_deref().unwrap_or_default();
        if password.is_empty() {
            return Err(ApiError::invalid("비밀번호를 넣어 주세요"));
        }
        if !auth::verify_password(password, &user.password_hash) {
            return Err(refuse(&state, user, &headers, Wrong::Password).await);
        }
    }
    let owner = customer::Entity::find_by_id(req.customer_id)
        .one(&state.db)
        .await?
        .ok_or_else(|| ApiError::not_found("고객"))?;
    let now = Utc::now();
    let timezone = settings::timezone_of(&state.db, Some(owner.id)).await?;
    let zone: Tz = timezone.parse().unwrap_or(chrono_tz::Asia::Seoul);
    let file = config_file::collect(&state.db, &owner, timezone, req.secrets, now).await?;
    let (content, end) = match req.format {
        FileFormat::Yaml => (config_file::yaml(&file, req.secrets)?, "yaml"),
        FileFormat::Json => (config_file::json(&file)?, "json"),
    };
    let day = now.with_timezone(&zone).format("%Y%m%d").to_string();
    if req.secrets {
        login_log::record_config(
            &state.db,
            ConfigEventKind::SecretsExported,
            login_log::address(&headers),
            owner.name.clone(),
        )
        .await?;
    }
    Ok(Json(ExportedFile {
        name: format!(
            "{}.{end}",
            config_file::file_stem(&owner.name, &day, req.secrets)
        ),
        content,
    }))
}

#[derive(Debug, Deserialize, Schema, Validate)]
#[serde(rename_all = "camelCase")]
pub struct CheckInput {
    /// 넣을 고객. None with `newCustomer` off: only whether the file can be read.
    #[garde(skip)]
    pub customer_id: Option<i32>,
    /// 새 고객으로 만들기.
    #[serde(default)]
    #[garde(skip)]
    pub new_customer: bool,
    #[garde(skip)]
    pub content: String,
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct CheckedFile {
    /// As it stands in the file: the name to begin with for a new customer.
    pub customer_name: String,
    pub plan: Option<CheckedPlan>,
}

/// 반영 전 확인 (13-5-2): the numbers of both choices, so that changing it shows at once.
#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct CheckedPlan {
    pub skip: Totals,
    pub overwrite: Totals,
    pub renamed: Vec<Renamed>,
    /// Told only with 덮어쓰기: 건너뛰기 leaves them out anyway.
    pub unclear: Vec<UnclearName>,
    pub left_out: Vec<LeftOut>,
    /// Goes back with 반영하기: another one then means that the settings changed in between.
    pub fingerprint: String,
}

/// Reading 5MB takes a moment, and the checks go on meanwhile.
async fn read(content: String) -> Result<ConfigFile, ApiError> {
    tokio::task::spawn_blocking(move || config_file::read(&content))
        .await
        .map_err(ApiError::internal)?
}

/// A new customer of that name, in the time zone of the file.
async fn new_customer<C: ConnectionTrait>(
    db: &C,
    name: String,
    file: &ConfigFile,
) -> Result<customer::Model, ApiError> {
    customers::add(
        db,
        CustomerInput {
            name,
            description: None,
            timezone: file.customer.timezone.clone(),
        },
    )
    .await
}

async fn existing<C: ConnectionTrait>(db: &C, id: i32) -> Result<customer::Model, ApiError> {
    customer::Entity::find_by_id(id)
        .one(db)
        .await?
        .ok_or_else(|| ApiError::not_found("고객"))
}

/// Nothing stays of it. It is done as 반영하기 would do it and taken back, so what is wrong with the file
/// shows now and not then.
#[vespera::route(post, path = "/check", tags = ["config-file"], error_status = [404, 422])]
pub async fn check(
    State(state): State<AppState>,
    Validated(Json(req)): Validated<Json<CheckInput>>,
) -> ApiResult<CheckedFile> {
    let file = read(req.content).await?;
    let customer_name = file.customer.name.trim().to_string();
    if req.customer_id.is_none() && !req.new_customer {
        return Ok(Json(CheckedFile {
            customer_name,
            plan: None,
        }));
    }
    let now = Utc::now();
    let txn = state.db.begin().await?;
    let target = match req.customer_id.filter(|_| !req.new_customer) {
        Some(id) => Some(existing(&txn, id).await?),
        None => None,
    };
    let plan = plan(&txn, &file, target.as_ref(), now).await?;
    let id = match target {
        Some(owner) => owner.id,
        // Its real name is typed next to the file; this one is free.
        None => {
            let name: String = auth::random_token().chars().take(50).collect();
            new_customer(&txn, name, &file).await?.id
        }
    };
    apply(&txn, &file, &plan, id, SameName::Overwrite, now).await?;
    txn.rollback().await?;
    Ok(Json(CheckedFile {
        customer_name,
        plan: Some(CheckedPlan {
            skip: plan.totals(&file, SameName::Skip),
            overwrite: plan.totals(&file, SameName::Overwrite),
            renamed: plan.renamed(&file),
            unclear: plan.unclear(&file),
            left_out: plan.left_out(&file),
            fingerprint: plan.fingerprint,
        }),
    }))
}

#[derive(Debug, Deserialize, Schema, Validate)]
#[serde(rename_all = "camelCase")]
pub struct ImportInput {
    #[garde(skip)]
    pub customer_id: Option<i32>,
    /// 새 고객으로 만들기: its name. customerId does not count then.
    #[garde(length(chars, max = 50))]
    pub new_customer_name: Option<String>,
    #[garde(skip)]
    pub content: String,
    #[garde(skip)]
    pub same_name: SameName,
    /// Of the check that was shown.
    #[garde(skip)]
    pub fingerprint: String,
}

/// 반영한 뒤 (13-5-8).
#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct ImportedFile {
    pub customer_id: i32,
    pub customer_name: String,
    pub created_customer: bool,
    pub totals: Totals,
    pub heartbeats: Vec<Named>,
    pub logos: Vec<Named>,
}

#[vespera::route(post, path = "/import", tags = ["config-file"], error_status = [404, 409, 422])]
pub async fn bring_in(
    State(state): State<AppState>,
    headers: HeaderMap,
    Validated(Json(req)): Validated<Json<ImportInput>>,
) -> ApiResult<ImportedFile> {
    let file = read(req.content).await?;
    let now = Utc::now();
    let txn = state.db.begin().await?;
    let created = req.new_customer_name.is_some();
    let target = match req.customer_id.filter(|_| !created) {
        Some(id) => Some(existing(&txn, id).await?),
        None if created => None,
        None => return Err(ApiError::invalid("고객을 골라 주세요")),
    };
    let plan = plan(&txn, &file, target.as_ref(), now).await?;
    if plan.fingerprint != req.fingerprint {
        return Err(ApiError::conflict(
            "settings_changed",
            "그 사이 설정이 바뀌었습니다",
        ));
    }
    let owner = match target {
        Some(owner) => owner,
        None => new_customer(&txn, req.new_customer_name.unwrap_or_default(), &file).await?,
    };
    let done = apply(&txn, &file, &plan, owner.id, req.same_name, now).await?;
    let totals = plan.totals(&file, req.same_name);
    let all = [
        &totals.monitors,
        &totals.channels,
        &totals.status_pages,
        &totals.maintenances,
        &totals.tags,
    ];
    let sum = |of: fn(&Counts) -> usize| all.iter().map(|c| of(c)).sum::<usize>();
    login_log::record_config(
        &txn,
        ConfigEventKind::Imported,
        login_log::address(&headers),
        imported_note(&owner.name, sum(|c| c.added), sum(|c| c.changed)),
    )
    .await?;
    txn.commit().await?;
    for id in done.reload {
        state.engine.reload(id);
    }
    // It is all in: a 점검 that is due begins at the next look at the clock when it cannot now.
    if let Err(e) = maintenances::begin_due(&state).await {
        say_err!("[설정 파일] 점검 시작 확인 실패: {}", e.message);
    }
    Ok(Json(ImportedFile {
        customer_id: owner.id,
        customer_name: owner.name,
        created_customer: created,
        totals,
        heartbeats: done.heartbeats,
        logos: done.logos,
    }))
}

/// "데브파이브(사내) · 추가 9 · 변경 4" of the 보안 기록, without what is 0.
fn imported_note(customer: &str, added: usize, changed: usize) -> String {
    let mut note = customer.to_string();
    for (what, count) in [("추가", added), ("변경", changed)] {
        if count > 0 {
            note.push_str(&format!(" · {what} {count}"));
        }
    }
    note
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::monitor::MonitorStatus;
    use crate::models::{admin_user, monitor as monitor_model, status_page as page_model};
    use crate::notify::naver_works;
    use crate::routes::api::{
        auth as login, channels, maintenances, monitors, public, status_pages, system,
    };
    use crate::services::config_file::plan::Out;
    use crate::services::config_file::{MissingOfChannel, MissingOfPage};
    use crate::services::summaries::testing;
    use crate::services::{headers, secrets};
    use sea_orm::{ActiveModelTrait, IntoActiveModel, Set};
    use serde_json::{Value, json};
    use vespera::axum::extract::{Path, Query};

    const PASSWORD: &str = "devup24-pass!";
    const HOOK: &str = "https://hooks.slack.com/services/T03K9/B000/XXXXabcd";
    const TOKEN: &str = "tok3n-of-the-target";

    struct Install {
        state: AppState,
        admin: Extension<CurrentAdmin>,
        customer_id: i32,
        /// Of the 네이버웍스 channel.
        key: String,
        /// Of the page's password.
        hash: String,
    }

    fn typed<T: serde::de::DeserializeOwned>(value: Value) -> Validated<Json<T>> {
        Validated(Json(serde_json::from_value(value).expect("input")))
    }

    /// One of everything, with a secret wherever there can be one.
    async fn install() -> Install {
        let state = testing::state().await;
        let now = Utc::now().fixed_offset();
        let user = admin_user::ActiveModel {
            username: Set("admin".to_string()),
            password_hash: Set(auth::hash_password(PASSWORD).unwrap()),
            created_at: Set(now),
            ..Default::default()
        }
        .insert(&state.db)
        .await
        .unwrap();
        let customer_id = customer::ActiveModel {
            name: Set("데브파이브 / 사내".to_string()),
            // It follows the install, and the file says which one that is.
            timezone: Set(None),
            is_default: Set(true),
            created_at: Set(now),
            ..Default::default()
        }
        .insert(&state.db)
        .await
        .unwrap()
        .id;
        let key = naver_works::testing::key_file();
        let hash = auth::hash_password("open sesame").unwrap();
        let on = || State(state.clone());
        let base = json!({ "customerId": customer_id, "emailTo": [], "isDefault": false });
        let with = |more: Value| {
            let mut all = base.clone();
            all.as_object_mut()
                .unwrap()
                .extend(more.as_object().unwrap().clone());
            all
        };
        let slack = with(json!({ "kind": "slack", "name": "yes", "webhookUrl": HOOK }));
        let Json(slack) = channels::create(on(), typed(slack)).await.unwrap();
        let works = with(
            json!({ "kind": "naverWorks", "name": "운영방", "naverWorks": {
            "clientId": "Kx3a9QwP7mZ2", "clientSecret": "s3cret-of-the-app",
            "serviceAccount": "a@b", "botId": "0123", "channelId": "a1b2", "privateKey": key,
        } }),
        );
        let _ = channels::create(on(), typed(works)).await.unwrap();
        let mail = with(json!({ "kind": "email", "name": "메일", "emailTo": ["ops@example.com"] }));
        let _ = channels::create(on(), typed(mail)).await.unwrap();
        // Two of one name: they are told apart by their id in the file.
        let api = json!({
            "customerId": customer_id, "name": "예약 API", "kind": "json",
            "target": "https://api.example.com/v1", "intervalSeconds": 60, "timeoutSeconds": 10,
            "failureThreshold": 3, "recoveryThreshold": 1, "jsonPath": "status",
            "jsonExpected": "ok", "jsonOperator": "ne", "requestBody": "{\n  \"a\": 1\n}",
            "requestHeaders": { "Authorization": format!("Bearer {TOKEN}"), "Accept": "*/*" },
            "tagNames": ["운영", "012"], "channelIds": [slack.id],
        });
        let Json(first) = monitors::create(on(), typed(api.clone())).await.unwrap();
        let Json(second) = monitors::create(on(), typed(api)).await.unwrap();
        let _ = monitors::pause(
            on(),
            Extension(CurrentAdmin {
                id: user.id,
                username: "admin".into(),
                session_id: 0,
            }),
            vespera::axum::extract::Path(second.id),
        )
        .await
        .unwrap();
        let page = json!({
            "customerId": customer_id, "slug": "devfive", "title": "서비스 상태",
            "monitors": [{ "monitorId": second.id, "groupName": "API" }, { "monitorId": first.id }],
        });
        let Json(page) = status_pages::create(on(), typed(page)).await.unwrap();
        let row = page_model::Entity::find_by_id(page.id)
            .one(&state.db)
            .await
            .unwrap()
            .unwrap();
        let mut am = row.into_active_model();
        am.is_private = Set(Some(true));
        am.password_hash = Set(Some(hash.clone()));
        am.logo_url = Set(Some("/api/uploads/1".to_string()));
        am.logo_alt = Set(Some("데브파이브".to_string()));
        am.update(&state.db).await.unwrap();
        let every = |title: &str| {
            json!({
                "customerId": customer_id, "title": title, "timezone": "Asia/Seoul", "byTag": true,
                "tagNames": ["운영"], "monitorIds": [], "pageIds": [page.id], "noticeDays": 3,
                "repeat": { "days": [7], "at": "03:00", "lengthMinutes": 60, "skipped": [] },
            })
        };
        let _ = maintenances::create(on(), typed(every("정기 점검")))
            .await
            .unwrap();
        let Json(gone) = maintenances::create(on(), typed(every("취소한 점검")))
            .await
            .unwrap();
        let _ = maintenances::cancel(on(), vespera::axum::extract::Path(gone.id))
            .await
            .unwrap();
        Install {
            admin: Extension(CurrentAdmin {
                id: user.id,
                username: "admin".into(),
                session_id: 0,
            }),
            customer_id,
            key,
            hash,
            state,
        }
    }

    impl Install {
        async fn export(
            &self,
            format: &str,
            password: Option<&str>,
            secrets: bool,
        ) -> ApiResult<ExportedFile> {
            let input = json!({
                "customerId": self.customer_id, "format": format, "secrets": secrets,
                "password": password,
            });
            send_out(
                State(self.state.clone()),
                self.admin.clone(),
                HeaderMap::new(),
                typed(input),
            )
            .await
        }

        async fn log(&self) -> Vec<(login::SecurityEventKind, Option<String>)> {
            let query = Query(login::LoginEventsQuery { limit: None });
            let Json(items) = login::events(State(self.state.clone()), self.admin.clone(), query)
                .await
                .unwrap();
            items.into_iter().map(|i| (i.kind, i.note)).collect()
        }
    }

    #[tokio::test]
    async fn without_its_secrets_a_file_says_what_is_missing() {
        let install = install().await;
        let Json(yaml) = install.export("yaml", None, false).await.unwrap();
        let day = Utc::now()
            .with_timezone(&chrono_tz::Asia::Seoul)
            .format("%Y%m%d");
        assert_eq!(yaml.name, format!("devup24-데브파이브---사내-{day}.yaml"));
        for secret in [
            HOOK,
            TOKEN,
            &install.hash,
            "s3cret-of-the-app",
            "PRIVATE KEY",
            "enc:v1:",
        ] {
            assert!(!yaml.content.contains(secret), "{secret}");
        }
        assert!(
            yaml.content
                .starts_with("# Devup24 설정 파일. 비밀 값은 빼고")
        );
        let file: ConfigFile = yaml_serde::from_str(&yaml.content).unwrap();
        // The same in JSON, which is YAML as well.
        let Json(other) = install.export("json", None, false).await.unwrap();
        assert!(other.name.ends_with(".json"));
        assert_eq!(
            yaml_serde::from_str::<ConfigFile>(&other.content).unwrap(),
            file
        );
        assert_eq!(
            serde_json::from_str::<ConfigFile>(&other.content).unwrap(),
            file
        );

        assert_eq!(file.customer.name, "데브파이브 / 사내");
        assert_eq!(file.customer.timezone.as_deref(), Some("Asia/Seoul"));
        assert_eq!(file.tags, ["012", "운영"]);
        let missing: Vec<_> = file.channels.iter().map(|c| c.missing.clone()).collect();
        use MissingOfChannel::{ClientSecret, PrivateKey, WebhookUrl};
        assert_eq!(
            missing,
            [vec![WebhookUrl], vec![ClientSecret, PrivateKey], vec![]]
        );
        assert_eq!(file.channels[2].email_to, ["ops@example.com"]);
        let [first, second] = &file.monitors[..] else {
            panic!("two")
        };
        assert_eq!((first.paused, second.paused), (false, true));
        assert_eq!(first.channels, [file.channels[0].id]);
        assert_eq!(first.request_headers.keys().collect::<Vec<_>>(), ["Accept"]);
        assert_eq!(first.missing[0].header, "Authorization");
        assert_eq!(first.missing[0].scheme.as_deref(), Some("Bearer"));
        assert_eq!(first.request_body.as_deref(), Some("{\n  \"a\": 1\n}"));
        let page = &file.status_pages[0];
        assert_eq!(page.missing, [MissingOfPage::Password]);
        assert!(page.is_private && page.has_logo && page.powered_by);
        assert_eq!(page.monitors[0].monitor, second.id);
        // The cancelled one is not there.
        let titles: Vec<_> = file.maintenances.iter().map(|m| m.title.as_str()).collect();
        assert_eq!(titles, ["정기 점검"]);
        assert_eq!(file.maintenances[0].pages, ["devfive"]);
        assert_eq!(install.log().await, []);
    }

    /// 13-5-4: the password again, a wrong one as at the login, and written to 보안 기록.
    #[tokio::test]
    async fn its_secrets_go_out_only_with_the_password() {
        let install = install().await;
        let none = install.export("yaml", None, true).await.unwrap_err();
        assert_eq!(none.message, "비밀번호를 넣어 주세요");
        let wrong = install
            .export("yaml", Some("nope"), true)
            .await
            .unwrap_err();
        assert_eq!((wrong.status, wrong.attempts_left), (401, Some(4)));

        let Json(yaml) = install.export("yaml", Some(PASSWORD), true).await.unwrap();
        assert!(yaml.name.ends_with("-secrets.yaml"));
        assert!(
            yaml.content
                .starts_with("# Devup24 설정 파일. 토큰, 비밀번호")
        );
        let file: ConfigFile = yaml_serde::from_str(&yaml.content).unwrap();
        assert_eq!(file.channels[0].webhook_url.as_deref(), Some(HOOK));
        let works = file.channels[1].naver_works.as_ref().unwrap();
        assert_eq!(works.client_secret.as_deref(), Some("s3cret-of-the-app"));
        assert_eq!(
            works.private_key.as_deref().map(str::trim),
            Some(install.key.trim())
        );
        let bearer = format!("Bearer {TOKEN}");
        assert_eq!(file.monitors[0].request_headers["Authorization"], bearer);
        assert_eq!(
            file.status_pages[0].password_hash.as_deref(),
            Some(install.hash.as_str())
        );
        assert!(file.channels.iter().all(|c| c.missing.is_empty()));
        assert!(file.monitors.iter().all(|m| m.missing.is_empty()));
        assert!(!yaml.content.contains("missing"));
        use login::SecurityEventKind::{Failed, SecretsExported};
        assert_eq!(
            install.log().await,
            [
                (SecretsExported, Some("데브파이브 / 사내".to_string())),
                (Failed, Some("비밀번호 틀림 (1/5)".to_string())),
            ]
        );
    }

    /// With another secret.key there is nothing to give, though it was asked for.
    #[tokio::test]
    async fn what_this_server_cannot_read_is_missing_too() {
        let install = install().await;
        for m in monitor_model::Entity::find()
            .all(&install.state.db)
            .await
            .unwrap()
        {
            let mut am = m.into_active_model();
            am.request_headers = Set(Some(json!({ "Authorization": "Bearer enc:v1:AAAA" })));
            am.update(&install.state.db).await.unwrap();
        }
        let Json(yaml) = install.export("yaml", Some(PASSWORD), true).await.unwrap();
        let file: ConfigFile = yaml_serde::from_str(&yaml.content).unwrap();
        assert!(!yaml.content.contains("enc:v1:"));
        assert_eq!(file.monitors[0].missing[0].header, "Authorization");
    }

    #[tokio::test]
    async fn of_no_customer_there_is_no_file() {
        let mut install = install().await;
        install.customer_id = 999;
        let gone = install.export("yaml", None, false).await.unwrap_err();
        assert_eq!(gone.status, 404);
    }

    impl Install {
        async fn check(&self, customer_id: Option<i32>, content: &str) -> ApiResult<CheckedFile> {
            let input = json!({
                "customerId": customer_id, "newCustomer": customer_id.is_none(), "content": content,
            });
            check(State(self.state.clone()), typed(input)).await
        }

        /// Checked and then put in, as the screen does it.
        async fn import(
            &self,
            into: Result<i32, &str>,
            content: &str,
            same_name: &str,
        ) -> ApiResult<ImportedFile> {
            let Json(checked) = self.check(into.ok(), content).await?;
            let input = json!({
                "customerId": into.ok(), "newCustomerName": into.err(), "content": content,
                "sameName": same_name, "fingerprint": checked.plan.unwrap().fingerprint,
            });
            bring_in(State(self.state.clone()), HeaderMap::new(), typed(input)).await
        }

        async fn file_of(&self, customer_id: i32) -> ConfigFile {
            let owner = existing(&self.state.db, customer_id).await.unwrap();
            let zone = "Asia/Seoul".to_string();
            config_file::collect(&self.state.db, &owner, zone, true, Utc::now())
                .await
                .unwrap()
        }

        async fn yaml(&self, secrets: bool) -> String {
            let password = secrets.then_some(PASSWORD);
            let Json(file) = self.export("yaml", password, secrets).await.unwrap();
            file.content
        }
    }

    fn numbers(c: &Counts) -> [usize; 4] {
        [c.added, c.changed, c.skipped, c.secrets]
    }

    /// Without what differs from one install to another: ids, and the address that another has.
    fn plain(mut file: ConfigFile) -> ConfigFile {
        let channels: Vec<i32> = file.channels.iter().map(|c| c.id).collect();
        let monitors: Vec<i32> = file.monitors.iter().map(|m| m.id).collect();
        let at = |all: &[i32], id: i32| all.iter().position(|x| *x == id).unwrap() as i32;
        file.customer.name.clear();
        for c in &mut file.channels {
            c.id = at(&channels, c.id);
        }
        for m in &mut file.monitors {
            m.id = at(&monitors, m.id);
            m.channels = m.channels.iter().map(|c| at(&channels, *c)).collect();
        }
        for p in &mut file.status_pages {
            p.slug.clear();
            p.has_logo = false;
            for s in &mut p.monitors {
                s.monitor = at(&monitors, s.monitor);
            }
        }
        for m in &mut file.maintenances {
            m.monitors = m.monitors.iter().map(|id| at(&monitors, *id)).collect();
            m.pages.clear();
        }
        file
    }

    #[tokio::test]
    async fn a_file_with_its_secrets_makes_the_same_customer_again() {
        let install = install().await;
        let yaml = install.yaml(true).await;
        let Json(read) = check(
            State(install.state.clone()),
            typed(json!({ "customerId": null, "content": yaml })),
        )
        .await
        .unwrap();
        // Before a customer is chosen, only that it can be read.
        assert_eq!(read.customer_name, "데브파이브 / 사내");
        assert!(read.plan.is_none());

        let Json(checked) = install.check(None, &yaml).await.unwrap();
        let plan = checked.plan.unwrap();
        assert_eq!(numbers(&plan.skip.monitors), [2, 0, 0, 0]);
        assert_eq!(plan.skip.paused, 1);
        assert_eq!(numbers(&plan.skip.channels), [3, 0, 0, 0]);
        assert_eq!(plan.renamed[0].to, "devfive-2");
        assert!(plan.unclear.is_empty() && !plan.overwrite.replaces_secrets);
        // Looking at it left nothing behind.
        assert_eq!(
            customer::Entity::find()
                .all(&install.state.db)
                .await
                .unwrap()
                .len(),
            1
        );

        let Json(done) = install.import(Err("새 고객"), &yaml, "skip").await.unwrap();
        assert!(done.created_customer && done.heartbeats.is_empty());
        assert_eq!(done.logos[0].name, "서비스 상태");
        let made = install.file_of(done.customer_id).await;
        assert_eq!(made.customer.name, "새 고객");
        assert_eq!(made.status_pages[0].slug, "devfive-2");
        assert_eq!(
            plain(made),
            plain(install.file_of(install.customer_id).await)
        );
        assert_eq!(
            install.log().await[0],
            (
                login::SecurityEventKind::SettingsImported,
                Some("새 고객 · 추가 9".to_string())
            )
        );
        // Again into the same: its "-2" is found, and the two of one name are told apart by nobody.
        let Json(again) = install.check(Some(done.customer_id), &yaml).await.unwrap();
        let plan = again.plan.unwrap();
        assert_eq!(numbers(&plan.overwrite.status_pages), [0, 0, 1, 0]);
        assert_eq!(numbers(&plan.overwrite.monitors), [0, 0, 2, 0]);
        assert_eq!(
            (plan.unclear[0].name.as_str(), plan.unclear[0].count),
            ("예약 API", 2)
        );
        assert_eq!(numbers(&plan.overwrite.maintenances), [0, 0, 1, 0]);
        let taken = install
            .import(Err("새 고객"), &yaml, "skip")
            .await
            .unwrap_err();
        assert_eq!(taken.code, "duplicate_name");
    }

    #[tokio::test]
    async fn what_came_without_its_secret_waits_for_it() {
        let install = install().await;
        let yaml = install.yaml(false).await;
        let Json(done) = install.import(Err("새 고객"), &yaml, "skip").await.unwrap();
        assert_eq!(numbers(&done.totals.channels), [3, 0, 0, 2]);
        assert_eq!(numbers(&done.totals.monitors), [2, 0, 0, 2]);
        assert_eq!(numbers(&done.totals.status_pages), [1, 0, 0, 1]);
        let db = &install.state.db;
        let of_new = |id: i32| id == done.customer_id;
        for m in monitor_model::Entity::find().all(db).await.unwrap() {
            if of_new(m.customer_id) {
                let lost = headers::lost(m.request_headers.as_ref()).unwrap();
                assert!(lost.empty && lost.auth == Some(headers::LostAuth::Bearer));
                // 일시 정지 goes before it.
                assert_eq!(headers::stops_checks(&m), m.status != MonitorStatus::Paused);
            }
        }
        let Json(warned) = system::warnings(State(install.state.clone()), install.admin.clone())
            .await
            .unwrap();
        let warned = warned.secrets.unwrap();
        assert_eq!(
            (
                warned.monitors.len(),
                warned.channels.len(),
                warned.pages.len()
            ),
            (2, 2, 1)
        );
        assert!(
            warned
                .monitors
                .iter()
                .chain(&warned.channels)
                .all(|s| s.empty)
        );
        // Neither the public nor a password opens the page, but an admin sees it.
        let door = |slug: &str| {
            public::door(
                State(install.state.clone()),
                Path(slug.to_string()),
                HeaderMap::new(),
            )
        };
        assert_eq!(door("devfive-2").await.unwrap_err().status, 404);
        assert!(door("devfive").await.is_ok());
        // A start says nothing of another key.
        assert_eq!(
            secrets::seal_stored(db).await.unwrap(),
            secrets::Stored::default()
        );
    }

    /// 덮어쓰기: what is not in the file stays, and so do its state and the secrets it came without.
    #[tokio::test]
    async fn overwriting_changes_the_settings_alone() {
        let install = install().await;
        let id = install.customer_id;
        let on = || State(install.state.clone());
        let more = json!({
            "customerId": id, "name": "홈페이지", "kind": "http", "target": "https://a.kr",
            "intervalSeconds": 60, "timeoutSeconds": 10, "failureThreshold": 3,
            "recoveryThreshold": 1, "requestHeaders": { "X-Api-Key": "k3y" },
        });
        let Json(own) = monitors::create(on(), typed(more)).await.unwrap();
        let before = install.file_of(id).await;
        let yaml = install.yaml(false).await;
        // The same file: nothing to do, whichever is chosen.
        let Json(same) = install.check(Some(id), &yaml).await.unwrap();
        let plan = same.plan.unwrap();
        for all in [&plan.skip, &plan.overwrite] {
            assert_eq!(numbers(&all.monitors), [0, 0, 3, 0]);
            assert_eq!(numbers(&all.channels), [0, 0, 3, 0]);
            assert_eq!(numbers(&all.status_pages), [0, 0, 1, 0]);
            assert_eq!(numbers(&all.maintenances), [0, 0, 1, 0]);
            assert_eq!(numbers(&all.tags), [0, 0, 2, 0]);
        }
        // Another state is no change (유진 12/23 09:25).
        assert!(yaml.contains("isPublished: true"));
        let state_only = yaml
            .replace("isPublished: true", "isPublished: false")
            .replace("isPrivate: true", "isPrivate: false")
            .replacen("paused: false", "paused: true", 3);
        let Json(state) = install.check(Some(id), &state_only).await.unwrap();
        assert_eq!(
            numbers(&state.plan.unwrap().overwrite.monitors),
            [0, 0, 3, 0]
        );

        let changed = state_only
            .replace("https://a.kr", "https://b.kr")
            .replace("title: 서비스 상태", "title: 새 제목")
            .replace("name: 운영방\n", "name: 운영방\n  # 봇을 바꿈\n")
            .replace("botId: '0123'", "botId: '0456'")
            .replace("noticeDays: 3", "noticeDays: 5");
        let Json(skipped) = install.import(Ok(id), &changed, "skip").await.unwrap();
        assert_eq!(numbers(&skipped.totals.monitors), [0, 0, 3, 0]);
        assert_eq!(install.file_of(id).await, before);

        let Json(checked) = install.check(Some(id), &changed).await.unwrap();
        assert!(!checked.plan.unwrap().overwrite.replaces_secrets);
        let Json(done) = install.import(Ok(id), &changed, "overwrite").await.unwrap();
        assert_eq!(numbers(&done.totals.monitors), [0, 1, 2, 0]);
        assert_eq!(numbers(&done.totals.channels), [0, 1, 2, 0]);
        assert!(!done.created_customer && done.logos.is_empty());
        let mut wanted = before.clone();
        wanted.monitors[2].target = Some("https://b.kr".to_string());
        wanted.channels[1].naver_works.as_mut().unwrap().bot_id = "0456".to_string();
        wanted.status_pages[0].title = "새 제목".to_string();
        wanted.maintenances[0].notice_days = 5;
        assert_eq!(install.file_of(id).await, wanted);
        assert_eq!(own.id, wanted.monitors[2].id);
    }

    /// 웹훅 (FR-025): its address and every header of it are secrets, whatever they are called.
    #[tokio::test]
    async fn a_webhook_goes_into_a_file_and_out_again() {
        use crate::notify::kind::ChannelKind::Webhook;
        let install = install().await;
        let id = install.customer_id;
        let hook = json!({
            "customerId": id, "name": "사내 알림 서버", "kind": "webhook",
            "webhookUrl": "http://10.0.0.31:8080/alerts?t=h00k",
            "requestHeaders": { "Authorization": "Bearer k3y-of-it", "X-Site-Id": "site-1024" },
        });
        let _ = channels::create(State(install.state.clone()), typed(hook))
            .await
            .unwrap();
        let hook_of = async |customer: i32| {
            let file = install.file_of(customer).await;
            file.channels
                .into_iter()
                .find(|c| c.kind == Webhook)
                .unwrap()
        };
        let before = hook_of(id).await;
        let bare = install.yaml(false).await;
        for secret in ["h00k", "10.0.0.31", "k3y-of-it", "site-1024"] {
            assert!(!bare.contains(secret), "{secret}");
        }
        let file: ConfigFile = yaml_serde::from_str(&bare).unwrap();
        let told = file.channels.iter().find(|c| c.kind == Webhook).unwrap();
        let names: Vec<_> = told
            .missing_headers
            .iter()
            .map(|h| (h.header.as_str(), h.scheme.as_deref()))
            .collect();
        assert_eq!(told.missing, [MissingOfChannel::WebhookUrl]);
        assert_eq!(
            names,
            [("Authorization", Some("Bearer")), ("X-Site-Id", None)]
        );

        // Where it came from nothing is another, and what else changes leaves the secrets be.
        let Json(same) = install.import(Ok(id), &bare, "overwrite").await.unwrap();
        assert_eq!(numbers(&same.totals.channels), [0, 0, 4, 0]);
        let changed = bare.replace(
            "kind: webhook\n  isDefault: false",
            "kind: webhook\n  isDefault: true",
        );
        assert_ne!(changed, bare);
        let Json(done) = install.import(Ok(id), &changed, "overwrite").await.unwrap();
        assert_eq!(numbers(&done.totals.channels), [0, 1, 3, 0]);
        let mut wanted = before.clone();
        wanted.is_default = true;
        assert_eq!(hook_of(id).await, wanted);

        // At another customer they are asked for afterwards, and until then nothing is sent.
        let Json(new) = install.import(Err("새 고객"), &bare, "skip").await.unwrap();
        assert_eq!(numbers(&new.totals.channels), [4, 0, 0, 3]);
        let Json(all) = channels::list(
            State(install.state.clone()),
            Query(channels::ChannelQuery {
                customer_id: Some(new.customer_id),
            }),
        )
        .await
        .unwrap();
        let shown = all.iter().find(|c| c.kind == Webhook).unwrap();
        assert!(shown.secret_lost && shown.secret_empty && shown.destination.is_empty());
        let asked: Vec<_> = shown
            .request_headers
            .iter()
            .map(|(n, v)| (n.as_str(), v.as_str()))
            .collect();
        assert_eq!(asked, [("Authorization", ""), ("X-Site-Id", "")]);

        // With its secrets it is the same one there.
        let full = install.yaml(true).await;
        let Json(new) = install
            .import(Err("또 다른 고객"), &full, "skip")
            .await
            .unwrap();
        assert_eq!(numbers(&new.totals.channels), [4, 0, 0, 0]);
        wanted.id = hook_of(new.customer_id).await.id;
        assert_eq!(hook_of(new.customer_id).await, wanted);
    }

    /// 게시 as the file says on a new page (FR-042); a file of v0.4.0 says nothing: published.
    #[rstest::rstest]
    #[case::not_published("isPublished: false", false)]
    #[case::published("isPublished: true", true)]
    #[case::of_v040("", true)]
    #[tokio::test]
    async fn a_new_page_is_published_as_the_file_says(#[case] line: &str, #[case] wanted: bool) {
        let install = install().await;
        let yaml = install.yaml(false).await;
        let file = yaml.replace("isPublished: true", line);
        let Json(done) = install.import(Err("새 고객"), &file, "skip").await.unwrap();
        let of = async |id| install.file_of(id).await.status_pages[0].is_published;
        assert_eq!(of(done.customer_id).await, wanted);
        // The one it came from is not touched.
        assert!(of(install.customer_id).await);
    }

    #[tokio::test]
    async fn a_secret_of_the_file_takes_the_place_of_the_saved_one() {
        let install = install().await;
        let id = install.customer_id;
        let yaml = install.yaml(true).await;
        let db = &install.state.db;
        let other = auth::hash_password("another one").unwrap();
        let new = yaml
            .replace(HOOK, "https://hooks.slack.com/services/new")
            .replace(&install.hash, &other);
        let Json(checked) = install.check(Some(id), &new).await.unwrap();
        assert!(checked.plan.unwrap().overwrite.replaces_secrets);
        let Json(_) = install.import(Ok(id), &new, "overwrite").await.unwrap();
        let now = install.file_of(id).await;
        assert_eq!(
            now.channels[0].webhook_url.as_deref(),
            Some("https://hooks.slack.com/services/new")
        );
        assert_eq!(
            now.status_pages[0].password_hash.as_deref(),
            Some(other.as_str())
        );

        // The page is public now: it stays so, and its password is no secret that changes (하린 09:28).
        let row = page_model::Entity::find().one(db).await.unwrap().unwrap();
        let mut am = row.into_active_model();
        am.is_private = Set(Some(false));
        am.password_hash = Set(None);
        am.update(db).await.unwrap();
        let only_page = new.replace("title: 서비스 상태", "title: 새 제목");
        let Json(checked) = install.check(Some(id), &only_page).await.unwrap();
        let plan = checked.plan.unwrap();
        assert_eq!(numbers(&plan.overwrite.status_pages), [0, 1, 0, 0]);
        assert!(!plan.overwrite.replaces_secrets);
        let Json(_) = install
            .import(Ok(id), &only_page, "overwrite")
            .await
            .unwrap();
        let row = page_model::Entity::find().one(db).await.unwrap().unwrap();
        assert_eq!((row.is_private, row.password_hash), (Some(false), None));
        assert_eq!(row.title, "새 제목");
        // Its own logo is still there.
        assert_eq!(row.logo_url.as_deref(), Some("/api/uploads/1"));
    }

    #[tokio::test]
    async fn all_of_it_goes_in_or_none() {
        let install = install().await;
        let yaml = install.yaml(false).await;
        let before = install.file_of(install.customer_id).await;
        // The last monitor is wrong: the check says which, and nothing of the rest stays.
        let at = yaml.rfind("timeoutSeconds: 10").unwrap();
        let wrong = format!("{}timeoutSeconds: 90{}", &yaml[..at], &yaml[at + 18..]);
        let e = install.check(None, &wrong).await.unwrap_err();
        assert_eq!(
            (e.code.as_str(), e.message.as_str()),
            (
                "bad_item",
                "감시 대상 ‘예약 API’: 시간 제한은 확인 주기보다 짧아야 합니다"
            )
        );
        // One of another server that offers 네이버웍스: this one does not.
        naver_works::testing::OFFERED.set(false);
        let e = install.check(None, &yaml).await.unwrap_err();
        naver_works::testing::OFFERED.set(true);
        assert_eq!(
            (e.code.as_str(), e.message.as_str()),
            (
                "bad_item",
                "알림 채널 ‘운영방’: 지원하지 않는 알림 채널입니다"
            )
        );
        let long = yaml.replace(
            "title: 서비스 상태",
            &format!("title: {}", "가".repeat(101)),
        );
        let e = install.check(None, &long).await.unwrap_err();
        assert!(
            e.message
                .ends_with("‘title’ 값이 너무 길거나 정해진 범위를 벗어났습니다")
        );
        let unsafe_hash = install.yaml(true).await.replace("m=19456", "m=4194304");
        let e = install.check(None, &unsafe_hash).await.unwrap_err();
        assert!(e.message.contains("passwordHash"), "{}", e.message);
        assert_eq!(
            customer::Entity::find()
                .all(&install.state.db)
                .await
                .unwrap()
                .len(),
            1
        );
        assert_eq!(install.file_of(install.customer_id).await, before);

        // Changed after it was looked at.
        let Json(checked) = install
            .check(Some(install.customer_id), &yaml)
            .await
            .unwrap();
        let input = json!({
            "customerId": install.customer_id, "content": yaml, "sameName": "overwrite",
            "fingerprint": checked.plan.unwrap().fingerprint,
        });
        let mail = json!({ "customerId": install.customer_id, "kind": "email", "name": "둘째", "emailTo": ["b@example.com"], "isDefault": false });
        let _ = channels::create(State(install.state.clone()), typed(mail))
            .await
            .unwrap();
        let e = bring_in(State(install.state.clone()), HeaderMap::new(), typed(input))
            .await
            .unwrap_err();
        assert_eq!((e.status, e.code.as_str()), (409, "settings_changed"));
        let none = json!({ "content": yaml, "sameName": "skip", "fingerprint": "" });
        let e = bring_in(State(install.state.clone()), HeaderMap::new(), typed(none))
            .await
            .unwrap_err();
        assert_eq!(e.message, "고객을 골라 주세요");
    }

    /// A file may be older than what it speaks of.
    #[tokio::test]
    async fn a_maintenance_that_cannot_be_is_left_out() {
        let install = install().await;
        let yaml = install.yaml(false).await;
        let m = |title: &str, more: &str| {
            format!(
                "- title: {title}\n  timezone: Asia/Seoul\n  noticeDays: 3\n  byTag: false\n{more}"
            )
        };
        let first = install.file_of(install.customer_id).await.monitors[0].id;
        let more = [
            m(
                "지난 점검",
                &format!(
                    "  starts: 2020-01-01T03:00\n  ends: 2020-01-01T04:00\n  monitors: [{first}]\n"
                ),
            ),
            m(
                "빈 점검",
                "  starts: 2099-01-01T03:00\n  ends: 2099-01-01T04:00\n",
            ),
            m(
                "새해 점검",
                &format!(
                    "  starts: 2099-01-01T03:00\n  ends: 2099-01-01T04:00\n  monitors: [{first}]\n"
                ),
            ),
        ]
        .concat();
        let Json(checked) = install.check(None, &format!("{yaml}{more}")).await.unwrap();
        let plan = checked.plan.unwrap();
        assert_eq!(numbers(&plan.skip.maintenances), [2, 0, 2, 0]);
        let left: Vec<_> = plan
            .left_out
            .iter()
            .map(|l| (l.title.as_str(), l.why))
            .collect();
        assert_eq!(
            left,
            [("지난 점검", Out::Over), ("빈 점검", Out::NoTargets)]
        );
    }
}
