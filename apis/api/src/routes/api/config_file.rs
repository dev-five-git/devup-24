//! 설정 파일 내보내기 (FR-042, SCR-13-5). Only the session of an admin opens this, as with API 키.

use chrono::Utc;
use chrono_tz::Tz;
use garde::Validate;
use sea_orm::EntityTrait;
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
use crate::routes::api::two_factor::account;
use crate::services::{config_file, login_log, settings};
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
pub async fn export(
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

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::{admin_user, monitor as monitor_model, status_page as page_model};
    use crate::notify::naver_works;
    use crate::routes::api::{auth as login, channels, maintenances, monitors, status_pages};
    use crate::services::config_file::{ConfigFile, MissingOfChannel, MissingOfPage};
    use crate::services::summaries::testing;
    use sea_orm::{ActiveModelTrait, IntoActiveModel, Set};
    use serde_json::{Value, json};
    use vespera::axum::extract::Query;

    const PASSWORD: &str = "devup24-pass!";
    const HOOK: &str = "https://hooks.slack.com/services/T03K9/B000/XXXXabcd";
    const TOKEN: &str = "tok3n-of-the-target";
    const HASH: &str = "$argon2id$v=19$hash-of-the-page";

    struct Install {
        state: AppState,
        admin: Extension<CurrentAdmin>,
        customer_id: i32,
        /// Of the 네이버웍스 channel.
        key: String,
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
        am.password_hash = Set(Some(HASH.to_string()));
        am.logo_url = Set(Some("/api/uploads/1".to_string()));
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
            export(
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
            HASH,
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
        assert_eq!(file.status_pages[0].password_hash.as_deref(), Some(HASH));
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
}
