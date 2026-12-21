use sea_orm::entity::prelude::*;

/// Files people upload (SCR-08-2 상태 페이지 로고), kept in the database so SQLite and PostgreSQL installs work alike; served at /api/public/files/{id}.
#[sea_orm::model]
#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "uploaded_file")]
pub struct Model {
    #[sea_orm(primary_key)]
    pub id: i32,
    /// The file name as uploaded (devfive-logo.svg), for the edit screen.
    pub name: String,
    /// image/png or image/svg+xml.
    pub mime: String,
    /// Bytes, at most 1MB.
    pub size: i32,
    /// The bytes, base64.
    pub data: String,
    #[sea_orm(default_value = "NOW()")]
    pub created_at: DateTimeWithTimeZone,
}

impl ActiveModelBehavior for ActiveModel {}
