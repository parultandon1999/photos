use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LibraryFolder {
    pub id: i64,
    pub path: String,
    pub label: String,
    pub added_at: String,
    pub last_scanned_at: Option<String>,
    pub item_count: i64,
    pub total_bytes: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MediaItem {
    pub id: i64,
    pub folder_id: i64,
    pub path: String,
    pub file_name: String,
    pub extension: String,
    pub format_id: String,
    pub format_label: String,
    pub mime_type: String,
    pub support_status: String,
    pub size_bytes: i64,
    pub width: Option<u32>,
    pub height: Option<u32>,
    pub orientation: Option<u32>,
    pub aspect_ratio: Option<f64>,
    pub date_taken: Option<String>,
    pub modified_at: Option<String>,
    pub created_at: Option<String>,
    pub added_at: String,
    pub camera_make: Option<String>,
    pub camera_model: Option<String>,
    pub is_favorite: bool,
    pub has_alpha: bool,
    pub thumb_key: Option<String>,
    pub gps_lat: Option<f64>,
    pub gps_lon: Option<f64>,
    pub face_count: Option<i64>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LibraryQuery {
    pub search: Option<String>,
    pub folder_id: Option<i64>,
    pub album_id: Option<i64>,
    pub favorites_only: Option<bool>,
    pub format_filter: Option<String>,
    pub smart_collection: Option<String>,
    pub geotagged_only: Option<bool>,
    pub people_filter: Option<String>, // "any" | "single" | "group" | "none"
    pub sort_field: Option<String>,
    pub sort_direction: Option<String>,
    pub limit: Option<i64>,
    pub offset: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PeopleCounts {
    pub any_people: i64,
    pub portraits: i64,
    pub groups: i64,
    pub unscanned: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Album {
    pub id: i64,
    pub name: String,
    pub cover_item_id: Option<i64>,
    pub cover_has_alpha: bool,
    pub item_count: i64,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SmartCollectionCounts {
    pub recently_added: i64,
    pub large_images: i64,
    pub raw_images: i64,
    pub screenshots: i64,
    pub geotagged: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LibraryQueryResult {
    pub items: Vec<MediaItem>,
    pub total: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LibraryStats {
    pub total_items: i64,
    pub total_folders: i64,
    pub total_bytes: i64,
    pub favorite_count: i64,
    pub thumb_cache_bytes: u64,
}

#[derive(Debug, Clone)]
pub struct UpsertMediaRecord {
    pub folder_id: i64,
    pub path: String,
    pub file_name: String,
    pub extension: String,
    pub format_id: String,
    pub format_label: String,
    pub mime_type: String,
    pub support_status: String,
    pub size_bytes: i64,
    pub width: Option<u32>,
    pub height: Option<u32>,
    pub orientation: Option<u32>,
    pub aspect_ratio: Option<f64>,
    pub date_taken: Option<String>,
    pub modified_at: Option<String>,
    pub created_at: Option<String>,
    pub camera_make: Option<String>,
    pub camera_model: Option<String>,
    pub lens_model: Option<String>,
    pub iso: Option<u32>,
    pub aperture: Option<String>,
    pub shutter_speed: Option<String>,
    pub focal_length: Option<String>,
    pub gps_lat: Option<f64>,
    pub gps_lon: Option<f64>,
    pub color_space: Option<String>,
    pub bit_depth: Option<u8>,
    pub has_alpha: bool,
    pub thumb_key: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExistingFileSignature {
    pub path: String,
    pub size_bytes: i64,
    pub modified_at: Option<String>,
}
