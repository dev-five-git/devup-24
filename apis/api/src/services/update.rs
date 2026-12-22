//! 새 버전 안내 (SCR-03-10): once a day Devup24 reads the latest stable release and the
//! admin screens show a banner while it is newer than this build.
//!
//! Source: DEVUP24_RELEASES_URL, default the GitHub "latest release" of the public
//! repository. A release is a security release when its name or notes contain "[security]"
//! or "보안 수정". The check can be turned off for servers without internet (SCR-13).

use chrono::{DateTime, Utc};
use sea_orm::DatabaseConnection;
use serde::{Deserialize, Serialize};
use serde_json::Value;

use super::settings;

pub const UPDATE_KEY: &str = "update_check";
pub const DISMISSED_KEY: &str = "update_dismissed";
pub const DEFAULT_RELEASES_URL: &str =
    "https://api.github.com/repos/dev-five-git/devup-24/releases/latest";

/// This build's version (the API and the app ship together).
pub const CURRENT: &str = env!("CARGO_PKG_VERSION");

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, vespera::Schema)]
#[serde(rename_all = "camelCase")]
pub struct Release {
    /// "0.1.2" (no leading v).
    pub version: String,
    pub security: bool,
    /// 바뀐 점 보기: the release page of the public repository.
    pub notes_url: String,
}

/// Stored under UPDATE_KEY.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateCheck {
    #[serde(default = "enabled_by_default")]
    pub enabled: bool,
    pub checked_at: Option<DateTime<Utc>>,
    pub latest: Option<Release>,
    /// Why the last check failed, for the settings screen.
    pub error: Option<String>,
}

fn enabled_by_default() -> bool {
    true
}

impl Default for UpdateCheck {
    fn default() -> Self {
        Self {
            enabled: true,
            checked_at: None,
            latest: None,
            error: None,
        }
    }
}

/// Stored under DISMISSED_KEY: a non-security version closed with ✕ (이 버전 다시 안 보기).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct Dismissed {
    pub version: Option<String>,
}

fn numbers(version: &str) -> Option<(u64, u64, u64)> {
    let core = version
        .trim()
        .trim_start_matches('v')
        .split(['-', '+'])
        .next()?;
    let mut parts = core.split('.').map(|p| p.parse::<u64>().ok());
    Some((
        parts.next()??,
        parts.next()??,
        parts.next().unwrap_or(Some(0))?,
    ))
}

/// True when latest is a higher major.minor.patch than current.
pub fn is_newer(latest: &str, current: &str) -> bool {
    matches!((numbers(latest), numbers(current)), (Some(l), Some(c)) if l > c)
}

/// Reads a GitHub release object; drafts and pre-releases are not offered.
pub fn parse_release(json: &Value) -> Option<Release> {
    if json["draft"].as_bool() == Some(true) || json["prerelease"].as_bool() == Some(true) {
        return None;
    }
    let tag = json["tag_name"].as_str()?;
    numbers(tag)?;
    let text = format!(
        "{} {}",
        json["name"].as_str().unwrap_or_default(),
        json["body"].as_str().unwrap_or_default()
    )
    .to_lowercase();
    Some(Release {
        version: tag.trim_start_matches('v').to_string(),
        security: text.contains("[security]") || text.contains("보안 수정"),
        notes_url: json["html_url"].as_str().unwrap_or_default().to_string(),
    })
}

/// Whether the banner shows: a newer release that was not closed — a security release
/// closed only for the session that closed it, any other closed for good.
pub fn shows(
    latest: Option<&Release>,
    dismissed: Option<&str>,
    session_dismissed: Option<&str>,
) -> bool {
    let Some(r) = latest else {
        return false;
    };
    if !is_newer(&r.version, CURRENT) {
        return false;
    }
    let closed = if r.security {
        session_dismissed
    } else {
        dismissed.or(session_dismissed)
    };
    closed != Some(r.version.as_str())
}

pub fn releases_url() -> String {
    std::env::var("DEVUP24_RELEASES_URL").unwrap_or_else(|_| DEFAULT_RELEASES_URL.to_string())
}

/// One check now; records the result (or the error) and returns it.
pub async fn check(db: &DatabaseConnection, http: &reqwest::Client) -> UpdateCheck {
    let fetched = async {
        if cfg!(feature = "demo") {
            return Ok(None);
        }
        let resp = http
            .get(releases_url())
            .header(reqwest::header::ACCEPT, "application/vnd.github+json")
            .send()
            .await
            .map_err(|e| format!("새 버전을 확인하지 못했습니다: {e}"))?;
        if resp.status() == reqwest::StatusCode::NOT_FOUND {
            return Ok(None);
        }
        if !resp.status().is_success() {
            return Err(format!(
                "새 버전을 확인하지 못했습니다: 응답 코드 {}",
                resp.status().as_u16()
            ));
        }
        let json: Value = resp
            .json()
            .await
            .map_err(|e| format!("새 버전 정보를 읽지 못했습니다: {e}"))?;
        Ok(parse_release(&json))
    }
    .await;
    record(db, fetched).await
}

/// Saves what a check found. The switch is read only now: a check can wait 20 seconds for an
/// answer, and someone may have turned it off in the meantime.
async fn record(db: &DatabaseConnection, fetched: Result<Option<Release>, String>) -> UpdateCheck {
    let mut state: UpdateCheck = settings::get(db, UPDATE_KEY)
        .await
        .ok()
        .flatten()
        .unwrap_or_default();
    state.checked_at = Some(Utc::now());
    match fetched {
        Ok(latest) => {
            state.latest = latest;
            state.error = None;
        }
        Err(e) => state.error = Some(e),
    }
    if let Err(e) = settings::put(db, UPDATE_KEY, &state).await {
        say_err!("[update] could not save the check: {e}");
    }
    state
}

/// Daily check while enabled, the first a minute after start.
pub async fn run(db: DatabaseConnection) {
    let http = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(20))
        .user_agent(concat!("Devup24/", env!("CARGO_PKG_VERSION")))
        .build()
        .unwrap_or_else(|_| reqwest::Client::new());
    tokio::time::sleep(std::time::Duration::from_secs(60)).await;
    loop {
        let enabled = settings::get::<_, UpdateCheck>(&db, UPDATE_KEY)
            .await
            .ok()
            .flatten()
            .is_none_or(|s| s.enabled);
        if enabled {
            check(&db, &http).await;
        }
        tokio::time::sleep(std::time::Duration::from_secs(24 * 3600)).await;
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use sea_orm::{ConnectOptions, ConnectionTrait, Database};
    use serde_json::json;

    fn release(version: &str, security: bool) -> Release {
        Release {
            version: version.into(),
            security,
            notes_url: String::new(),
        }
    }

    #[test]
    fn compares_versions_by_number() {
        assert!(is_newer("0.1.2", "0.1.0"));
        assert!(is_newer("v0.10.0", "0.9.9"));
        assert!(is_newer("1.0.0", "0.99.99"));
        assert!(!is_newer("0.1.0", "0.1.0"));
        assert!(!is_newer("0.0.9", "0.1.0"));
        assert!(!is_newer("0.1.1-rc.1", "0.1.1"));
        assert!(!is_newer("not-a-version", "0.1.0"));
    }

    #[test]
    fn reads_github_releases() {
        let r = parse_release(&json!({
            "tag_name": "v0.1.2",
            "name": "v0.1.2",
            "body": "## Fixes\n- [security] session cookie",
            "html_url": "https://github.com/dev-five-git/devup-24/releases/tag/v0.1.2",
            "draft": false,
            "prerelease": false
        }))
        .unwrap();
        assert_eq!(r.version, "0.1.2");
        assert!(r.security);
        assert!(r.notes_url.ends_with("/v0.1.2"));
        let plain = parse_release(&json!({"tag_name": "v0.1.3", "body": "버그 수정"})).unwrap();
        assert!(!plain.security);
        let korean =
            parse_release(&json!({"tag_name": "0.1.4", "name": "0.1.4 보안 수정"})).unwrap();
        assert!(korean.security);
        assert_eq!(
            parse_release(&json!({"tag_name": "v0.2.0", "prerelease": true})),
            None
        );
        assert_eq!(
            parse_release(&json!({"tag_name": "v0.2.0", "draft": true})),
            None
        );
        assert_eq!(parse_release(&json!({"tag_name": "nightly"})), None);
    }

    #[test]
    fn closing_hides_a_version_and_security_comes_back_next_login() {
        let newer = release("99.0.0", false);
        assert!(shows(Some(&newer), None, None));
        assert!(!shows(Some(&newer), Some("99.0.0"), None));
        assert!(!shows(Some(&newer), None, Some("99.0.0")));
        assert!(shows(Some(&newer), Some("98.0.0"), None));
        let security = release("99.0.0", true);
        // Closed in this session: hidden. The install-wide record does not hide it.
        assert!(!shows(Some(&security), None, Some("99.0.0")));
        assert!(shows(Some(&security), Some("99.0.0"), None));
        assert!(!shows(Some(&release(CURRENT, false)), None, None));
        assert!(!shows(None, None, None));
    }

    #[tokio::test]
    async fn a_check_that_ends_late_leaves_the_switch_as_it_is() {
        let mut options = ConnectOptions::new("sqlite::memory:");
        options.max_connections(1);
        let db = Database::connect(options).await.unwrap();
        db.execute_unprepared(
            "CREATE TABLE app_setting (key TEXT PRIMARY KEY, value TEXT, updated_at TEXT)",
        )
        .await
        .unwrap();
        // Never saved: on.
        let found = record(&db, Ok(Some(release("99.0.0", false)))).await;
        assert!(found.enabled && found.checked_at.is_some());
        // Turned off while a check was waiting for its answer.
        let off = UpdateCheck {
            enabled: false,
            ..found
        };
        settings::put(&db, UPDATE_KEY, &off).await.unwrap();
        let late = record(&db, Err("응답 없음".into())).await;
        assert!(!late.enabled);
        assert_eq!(late.error.as_deref(), Some("응답 없음"));
        // A failed check keeps the version the last one found.
        assert_eq!(late.latest, Some(release("99.0.0", false)));
        let saved: UpdateCheck = settings::get(&db, UPDATE_KEY).await.unwrap().unwrap();
        assert_eq!(saved, late);
    }
}
