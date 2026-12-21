use sea_orm::{Database, DatabaseConnection};
use std::env;
use std::path::Path;

#[derive(Clone)]
pub struct Config {
    pub database_url: String,
    pub port: u16,
    /// 0.0.0.0, or 127.0.0.1 in an installed copy where only its own screens call the API.
    pub listen: [u8; 4],
    /// Mark the session cookie Secure. Turn on when served over HTTPS.
    pub secure_cookies: bool,
}

impl Config {
    /// `bundled`: an installed copy's data folder and API port (see web.rs); PORT then belongs
    /// to the screens.
    pub fn from_env(bundled: Option<(&Path, u16)>) -> Self {
        // SQLite in DEVUP24_DATA_DIR (default ./data, or data/ beside an installed binary)
        // unless DATABASE_URL points elsewhere.
        let database_url = env::var("DATABASE_URL").unwrap_or_else(|_| {
            let dir = env::var("DEVUP24_DATA_DIR").unwrap_or_else(|_| match bundled {
                Some((data, _)) => data.display().to_string(),
                None => "./data".to_string(),
            });
            std::fs::create_dir_all(&dir).expect("data directory must be writable");
            format!("sqlite:{dir}/devup24.db?mode=rwc")
        });
        println!("database: {}", redact(&database_url));

        Self {
            database_url,
            port: match bundled {
                Some((_, api)) => api,
                None => env::var("PORT")
                    .unwrap_or_else(|_| "8000".to_string())
                    .parse()
                    .expect("PORT must be a valid number"),
            },
            listen: if bundled.is_some() {
                [127, 0, 0, 1]
            } else {
                [0, 0, 0, 0]
            },
            secure_cookies: matches!(
                env::var("DEVUP24_SECURE_COOKIES").as_deref(),
                Ok("1" | "true")
            ),
        }
    }
}

/// Hides credentials (user:password@) before the URL reaches the log.
pub fn redact(url: &str) -> String {
    match (url.find("://"), url.rfind('@')) {
        (Some(s), Some(at)) if at > s => format!("{}://***@{}", &url[..s], &url[at + 1..]),
        _ => url.to_string(),
    }
}

pub async fn create_db_connection(database_url: &str) -> DatabaseConnection {
    Database::connect(database_url)
        .await
        .expect("Failed to connect to database")
}

#[cfg(test)]
mod tests {
    use super::redact;

    #[test]
    fn credentials_never_reach_the_log() {
        assert_eq!(
            redact("postgres://u:p@db:5432/x"),
            "postgres://***@db:5432/x"
        );
        assert_eq!(
            redact("sqlite:./data/devup24.db?mode=rwc"),
            "sqlite:./data/devup24.db?mode=rwc"
        );
    }
}
