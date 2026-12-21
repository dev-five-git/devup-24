//! Uploaded files (SCR-08-2 상태 페이지 로고): kept in the database, served publicly.

use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use chrono::Utc;
use garde::Validate;
use sea_orm::{ActiveModelTrait, Set};
use serde::{Deserialize, Serialize};
use vespera::Schema;
use vespera::Validated;
use vespera::axum::Json;
use vespera::axum::extract::State;

use crate::error::{ApiError, ApiResult};
use crate::models::uploaded_file;
use crate::utils::AppState;

/// 로고: PNG·SVG, 1MB 이하 (SCR-08-2).
pub const MAX_BYTES: usize = 1024 * 1024;
const MIMES: [&str; 2] = ["image/png", "image/svg+xml"];

#[derive(Debug, Deserialize, Schema, Validate)]
#[serde(rename_all = "camelCase")]
pub struct UploadInput {
    #[garde(length(chars, min = 1, max = 255))]
    pub name: String,
    #[garde(length(max = 100))]
    pub mime: String,
    /// The file's bytes, base64.
    #[garde(length(max = 2_000_000))]
    pub data: String,
}

#[derive(Debug, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub struct Uploaded {
    pub id: i32,
    /// Where the public page loads it from.
    pub url: String,
    pub name: String,
    pub size: i64,
}

/// "2.4MB", "18KB": the size people read on the edit screen.
pub fn size_label(bytes: usize) -> String {
    if bytes >= MAX_BYTES {
        let tenths = (bytes * 10 + MAX_BYTES / 2) / MAX_BYTES;
        format!("{}.{}MB", tenths / 10, tenths % 10)
    } else {
        format!("{}KB", bytes.div_ceil(1024))
    }
}

/// Checks and decodes an upload; the refusal is the sentence the edit screen shows.
pub fn accept(input: &UploadInput) -> Result<Vec<u8>, ApiError> {
    if !MIMES.contains(&input.mime.as_str()) {
        return Err(ApiError::invalid("PNG나 SVG 파일만 올릴 수 있습니다"));
    }
    let bytes = STANDARD
        .decode(input.data.trim())
        .map_err(|_| ApiError::invalid("파일을 읽지 못했습니다. 다시 올려 주세요"))?;
    if bytes.len() > MAX_BYTES {
        return Err(ApiError::invalid(format!(
            "1MB가 넘는 파일은 올릴 수 없습니다 ({}). 크기를 줄여 다시 올려 주세요.",
            size_label(bytes.len())
        )));
    }
    Ok(bytes)
}

/// SCR-08-2 로고 올리기.
#[vespera::route(post, tags = ["uploads"], error_status = [422])]
pub async fn upload(
    State(state): State<AppState>,
    Validated(Json(input)): Validated<Json<UploadInput>>,
) -> ApiResult<Uploaded> {
    let bytes = accept(&input)?;
    let size = i32::try_from(bytes.len()).unwrap_or(i32::MAX);
    let f = uploaded_file::ActiveModel {
        name: Set(input.name.trim().to_string()),
        mime: Set(input.mime.clone()),
        size: Set(size),
        data: Set(STANDARD.encode(&bytes)),
        created_at: Set(Utc::now().fixed_offset()),
        ..Default::default()
    }
    .insert(&state.db)
    .await?;
    Ok(Json(Uploaded {
        url: file_url(f.id),
        id: f.id,
        name: f.name,
        size: i64::from(f.size),
    }))
}

pub fn file_url(id: i32) -> String {
    format!("/api/public/files/{id}")
}

/// The uploaded file a page's logo address points at, if it is one of ours.
pub fn file_id(url: &str) -> Option<i32> {
    url.strip_prefix("/api/public/files/")?.parse().ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn input(mime: &str, bytes: &[u8]) -> UploadInput {
        UploadInput {
            name: "logo.svg".into(),
            mime: mime.into(),
            data: STANDARD.encode(bytes),
        }
    }

    #[test]
    fn takes_png_and_svg_up_to_1mb() {
        assert_eq!(
            accept(&input("image/svg+xml", b"<svg/>")).unwrap(),
            b"<svg/>"
        );
        assert!(accept(&input("image/png", &vec![0; MAX_BYTES])).is_ok());
        assert_eq!(
            accept(&input("image/png", &vec![0; MAX_BYTES * 24 / 10]))
                .unwrap_err()
                .message,
            "1MB가 넘는 파일은 올릴 수 없습니다 (2.4MB). 크기를 줄여 다시 올려 주세요."
        );
        assert_eq!(
            accept(&input("image/jpeg", b"x")).unwrap_err().message,
            "PNG나 SVG 파일만 올릴 수 있습니다"
        );
        let mut broken = input("image/png", b"x");
        broken.data = "%%%".into();
        assert!(accept(&broken).is_err());
    }

    #[test]
    fn sizes_read_like_the_design() {
        assert_eq!(size_label(18 * 1024), "18KB");
        assert_eq!(size_label(1), "1KB");
        assert_eq!(size_label(MAX_BYTES), "1.0MB");
        assert_eq!(size_label(MAX_BYTES * 24 / 10), "2.4MB");
    }
}
