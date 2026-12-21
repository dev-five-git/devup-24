//! Schema migrations must apply cleanly on every supported backend.
//! SQLite is the default for the desktop app and container; Postgres is optional.

use sea_orm::{ConnectionTrait, Database, DatabaseConnection, Statement};

const TABLES: [&str; 17] = [
    "admin_session",
    "admin_user",
    "app_setting",
    "check_result",
    "customer",
    "incident",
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
        eprintln!("skipping postgres migration test: DB_* variables are not set");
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
}
