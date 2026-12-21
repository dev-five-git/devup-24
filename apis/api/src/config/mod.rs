use sea_orm::{Database, DatabaseConnection};
use std::env;

#[derive(Clone)]
pub struct Config {
    pub database_url: String,
    pub port: u16,
    /// Mark the session cookie Secure. Turn on when served over HTTPS.
    pub secure_cookies: bool,
}

impl Config {
    pub fn from_env() -> Self {
        // SQLite in DEVUP24_DATA_DIR (default ./data) unless DATABASE_URL points elsewhere.
        let database_url = env::var("DATABASE_URL").unwrap_or_else(|_| {
            let dir = env::var("DEVUP24_DATA_DIR").unwrap_or_else(|_| "./data".to_string());
            std::fs::create_dir_all(&dir).expect("data directory must be writable");
            format!("sqlite:{dir}/devup24.db?mode=rwc")
        });
        println!("database: {}", redact(&database_url));

        Self {
            database_url,
            port: env::var("PORT")
                .unwrap_or_else(|_| "8000".to_string())
                .parse()
                .expect("PORT must be a valid number"),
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
