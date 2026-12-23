//! Schema migrations must apply cleanly on every supported backend.
//! SQLite is the default for the desktop app and container; Postgres is optional.

use sea_orm::{ConnectionTrait, Database, DatabaseConnection, Statement};

const TABLES: [&str; 25] = [
    "admin_recovery_code",
    "admin_session",
    "admin_user",
    "api_key",
    "api_key_event",
    "api_request",
    "app_setting",
    "check_result",
    "check_summary",
    "customer",
    "incident",
    "login_challenge",
    "login_event",
    "monitor",
    "monitor_channel",
    "monitor_event",
    "monitor_tag",
    "notification_channel",
    "notification_log",
    "status_notice",
    "status_notice_update",
    "status_page",
    "status_page_monitor",
    "system_event",
    "tag",
];

async fn assert_tables_exist(db: &DatabaseConnection) {
    for table in TABLES {
        let sql = format!("SELECT COUNT(*) AS n FROM {table}");
        let row = db
            .query_one_raw(Statement::from_string(db.get_database_backend(), sql))
            .await
            .unwrap_or_else(|e| panic!("table {table} is not queryable: {e}"));
        assert!(row.is_some(), "table {table} returned no row");
    }
}

#[tokio::test]
async fn migrations_apply_on_sqlite() {
    let path = std::env::temp_dir().join(format!("devup24-migration-{}.db", std::process::id()));
    let _ = std::fs::remove_file(&path);
    let url = format!("sqlite:{}?mode=rwc", path.display());
    let db = Database::connect(&url).await.expect("open sqlite");
    vespertide::vespertide_migration!(&db)
        .await
        .expect("migrate sqlite");
    // Running twice must be a no-op (startup runs it on every launch).
    vespertide::vespertide_migration!(&db)
        .await
        .expect("re-run migrate sqlite");
    assert_tables_exist(&db).await;
    drop(db);
    let _ = std::fs::remove_file(&path);
}

/// Runs only where a Postgres service is provided (CI sets DB_URL/DB_PORT/DB_ID/DB_PW/DB_DB).
#[tokio::test]
async fn migrations_apply_on_postgres_when_configured() {
    let vars = ["DB_URL", "DB_PORT", "DB_ID", "DB_PW", "DB_DB"].map(|k| std::env::var(k).ok());
    let [Some(host), Some(port), Some(user), Some(pw), Some(name)] = vars else {
        say_err!("skipping postgres migration test: DB_* variables are not set");
        return;
    };
    let url = format!("postgres://{user}:{pw}@{host}:{port}/{name}");
    let db = Database::connect(&url).await.expect("open postgres");
    vespertide::vespertide_migration!(&db)
        .await
        .expect("migrate postgres");
    vespertide::vespertide_migration!(&db)
        .await
        .expect("re-run migrate postgres");
    assert_tables_exist(&db).await;
    crate::services::summaries::testing::days_outlive_their_checks(&db).await;
}

/// vespertide 0.3.0 adds most columns on SQLite by rebuilding the table
/// (CREATE x_temp, copy, DROP x, rename). With foreign keys on, DROP TABLE fires
/// ON DELETE CASCADE in every child table, so an upgrade silently deletes check
/// history, tags and links (reproduced on 2026-12-21 with a NOT NULL boolean and
/// an enum column on monitor). Until vespertide disables foreign keys around the
/// rebuild, every revision after the first may only create tables or add
/// nullable scalar columns, which SQLite applies with a plain ALTER TABLE ADD COLUMN.
#[test]
fn later_revisions_never_rebuild_sqlite_tables() {
    let dir = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("migrations");
    let mut files: Vec<_> = std::fs::read_dir(&dir)
        .expect("migrations directory")
        .filter_map(Result::ok)
        .map(|e| e.path())
        .filter(|p| p.extension().is_some_and(|x| x == "json"))
        .collect();
    files.sort();
    assert!(!files.is_empty(), "no migrations found");
    let mut problems = Vec::new();
    for path in files.iter().skip(1) {
        let text = std::fs::read_to_string(path).expect("read migration");
        let json: serde_json::Value = serde_json::from_str(&text).expect("migration json");
        let name = path
            .file_name()
            .unwrap_or_default()
            .to_string_lossy()
            .to_string();
        for action in json["actions"].as_array().into_iter().flatten() {
            match action["type"].as_str().unwrap_or_default() {
                "create_table" | "add_index" => {}
                "add_column" => {
                    let col = &action["column"];
                    let column = col["name"].as_str().unwrap_or_default();
                    if col["nullable"] != serde_json::Value::Bool(true) {
                        problems.push(format!("{name}: {column} must be nullable"));
                    }
                    if !col["type"].is_string() {
                        problems.push(format!(
                            "{name}: {column} must be a scalar type, not an enum"
                        ));
                    }
                    if !col["default"].is_null()
                        || col
                            .get("unique")
                            .is_some_and(|u| !u.is_null() && *u != serde_json::Value::Bool(false))
                    {
                        problems.push(format!(
                            "{name}: {column} must not add a default or unique constraint"
                        ));
                    }
                }
                other => problems.push(format!("{name}: action {other} rebuilds tables on SQLite")),
            }
        }
    }
    assert!(
        problems.is_empty(),
        "SQLite-unsafe migrations:\n{}",
        problems.join("\n")
    );
}
