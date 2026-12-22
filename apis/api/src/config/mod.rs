use sea_orm::{ConnectOptions, Database, DatabaseConnection};
use std::env;
use std::path::{Path, PathBuf};

/// The 체험판's database (--features demo): made at every start, gone with the process, so it
/// can never touch a real install's data.
pub const IN_MEMORY: &str = "sqlite::memory:";

#[derive(Clone)]
pub struct Config {
    pub database_url: String,
    /// Where the SQLite file and the key of the stored secrets are.
    pub data_dir: PathBuf,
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
        let data_dir = env::var("DEVUP24_DATA_DIR").map_or_else(
            |_| match bundled {
                Some((data, _)) => data.to_path_buf(),
                None => PathBuf::from("./data"),
            },
            PathBuf::from,
        );
        let database_url = if cfg!(feature = "demo") {
            IN_MEMORY.to_string()
        } else {
            env::var("DATABASE_URL").unwrap_or_else(|_| {
                std::fs::create_dir_all(&data_dir).expect("data directory must be writable");
                format!("sqlite:{}/devup24.db?mode=rwc", data_dir.display())
            })
        };
        say!("database: {}", redact(&database_url));

        Self {
            database_url,
            data_dir,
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
    let mut options = ConnectOptions::new(database_url);
    if database_url == IN_MEMORY {
        // The data lives as long as its connection: never close it.
        options
            .max_connections(1)
            .min_connections(1)
            .idle_timeout(None)
            .max_lifetime(None);
    }
    Database::connect(options)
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
