use crate::database::models::UpsertMediaRecord;
use crate::database::Database;
use crate::image_engine::formats::{is_known_image_extension, SupportStatus};
use crate::metadata::inspect_image;
use crate::thumbnails::compute_thumb_key;
use chrono::{DateTime, NaiveDateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use tauri::{AppHandle, Emitter};
use walkdir::WalkDir;

pub const EVENT_SCAN_PROGRESS: &str = "library:scan-progress";
pub const EVENT_SCAN_COMPLETE: &str = "library:scan-complete";

const BATCH_SIZE: usize = 40;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScanProgress {
    pub folder_id: i64,
    pub folder_label: String,
    pub scanned: usize,
    pub indexed: usize,
    pub skipped: usize,
    pub total_discovered: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScanComplete {
    pub folder_id: i64,
    pub folder_label: String,
    pub indexed: usize,
    pub skipped: usize,
    pub pruned: usize,
    pub cancelled: bool,
}

pub fn scan_folder(
    app: &AppHandle,
    db: &Arc<Database>,
    folder_id: i64,
    folder_path: &Path,
    folder_label: &str,
    cancel_flag: &AtomicBool,
) -> Result<ScanComplete, String> {
    if !folder_path.exists() || !folder_path.is_dir() {
        return Err(format!("Folder is unavailable: {}", folder_path.display()));
    }

    let existing_list = db.existing_signatures_for_folder(folder_id)?;
    let existing_map: HashMap<String, (i64, Option<String>)> = existing_list
        .into_iter()
        .map(|s| (s.path, (s.size_bytes, s.modified_at)))
        .collect();

    // First pass: discover candidate image paths cleanly without loading pixels.
    let mut candidate_paths = Vec::new();
    for entry in WalkDir::new(folder_path)
        .follow_links(false)
        .into_iter()
        .filter_map(|e| e.ok())
    {
        if cancel_flag.load(Ordering::Relaxed) {
            break;
        }
        if !entry.file_type().is_file() {
            continue;
        }
        let path = entry.path();
        let is_img = path
            .extension()
            .and_then(|e| e.to_str())
            .map(is_known_image_extension)
            .unwrap_or(false);
        if is_img {
            candidate_paths.push(path.to_path_buf());
        }
    }

    let total_discovered = candidate_paths.len();
    let mut seen_paths = HashSet::with_capacity(total_discovered);
    let mut batch: Vec<UpsertMediaRecord> = Vec::with_capacity(BATCH_SIZE);
    let mut scanned = 0usize;
    let mut indexed = 0usize;
    let mut skipped = 0usize;
    let mut cancelled = false;

    for path in candidate_paths {
        if cancel_flag.load(Ordering::Relaxed) {
            cancelled = true;
            break;
        }

        scanned += 1;
        let path_str = path.to_string_lossy().into_owned();
        seen_paths.insert(path_str.clone());

        // Incremental skip: if size & modified timestamp match our SQLite row, skip re-inspecting!
        if let Ok(meta) = std::fs::metadata(&path) {
            let size = meta.len() as i64;
            let modified_rfc = meta
                .modified()
                .ok()
                .map(|t| {
                    let dt: DateTime<Utc> = t.into();
                    dt.to_rfc3339()
                });
            if let Some((prev_size, prev_mod)) = existing_map.get(&path_str) {
                if *prev_size == size && *prev_mod == modified_rfc {
                    skipped += 1;
                    if scanned % 25 == 0 || scanned == total_discovered {
                        let _ = app.emit(
                            EVENT_SCAN_PROGRESS,
                            ScanProgress {
                                folder_id,
                                folder_label: folder_label.to_string(),
                                scanned,
                                indexed,
                                skipped,
                                total_discovered,
                            },
                        );
                    }
                    continue;
                }
            }
        }

        if let Ok(inspection) = inspect_image(&path) {
            let (width, height, color_space, bit_depth, has_alpha) = match inspection.image {
                Some(meta) => (
                    Some(meta.width),
                    Some(meta.height),
                    Some(meta.color_space),
                    Some(meta.bit_depth),
                    meta.has_alpha,
                ),
                None => (None, None, None, None, false),
            };

            let aspect_ratio = match (width, height) {
                (Some(w), Some(h)) if h > 0 => Some((w as f64 / h as f64).clamp(0.25, 4.5)),
                _ => None,
            };

            let normalized_date = inspection
                .exif
                .date_taken
                .as_deref()
                .and_then(normalize_exif_date)
                .or_else(|| inspection.exif.date_taken.clone());

            let support_status = match inspection.format.descriptor.status {
                SupportStatus::Supported => "supported",
                SupportStatus::RequiresExternalCodec => "requires_external_codec",
                SupportStatus::Unsupported => "unsupported",
            };

            let thumb_key = compute_thumb_key(
                &inspection.file.full_path,
                inspection.file.size_bytes as i64,
                inspection.file.modified_at.as_deref(),
            );

            batch.push(UpsertMediaRecord {
                folder_id,
                path: inspection.file.full_path,
                file_name: inspection.file.file_name,
                extension: inspection.file.extension,
                format_id: format!("{:?}", inspection.format.descriptor.id).to_lowercase(),
                format_label: inspection.format.descriptor.label,
                mime_type: inspection.format.descriptor.mime_type,
                support_status: support_status.to_string(),
                size_bytes: inspection.file.size_bytes as i64,
                width,
                height,
                orientation: inspection.exif.orientation,
                aspect_ratio,
                date_taken: normalized_date,
                modified_at: inspection.file.modified_at,
                created_at: inspection.file.created_at,
                camera_make: inspection.exif.camera_make,
                camera_model: inspection.exif.camera_model,
                lens_model: inspection.exif.lens_model,
                iso: inspection.exif.iso,
                aperture: inspection.exif.aperture,
                shutter_speed: inspection.exif.shutter_speed,
                focal_length: inspection.exif.focal_length,
                gps_lat: inspection.exif.gps_latitude,
                gps_lon: inspection.exif.gps_longitude,
                color_space,
                bit_depth,
                has_alpha,
                thumb_key,
            });
            indexed += 1;
        }

        if batch.len() >= BATCH_SIZE {
            let _ = db.upsert_media_batch(&batch);
            batch.clear();
            let _ = app.emit(
                EVENT_SCAN_PROGRESS,
                ScanProgress {
                    folder_id,
                    folder_label: folder_label.to_string(),
                    scanned,
                    indexed,
                    skipped,
                    total_discovered,
                },
            );
        }
    }

    if !batch.is_empty() {
        let _ = db.upsert_media_batch(&batch);
    }

    let pruned = if !cancelled {
        db.prune_missing_in_folder(folder_id, &seen_paths).unwrap_or(0)
    } else {
        0
    };

    if !cancelled {
        let _ = db.mark_folder_scanned(folder_id);
    }

    let complete = ScanComplete {
        folder_id,
        folder_label: folder_label.to_string(),
        indexed,
        skipped,
        pruned,
        cancelled,
    };
    let _ = app.emit(EVENT_SCAN_COMPLETE, complete.clone());
    Ok(complete)
}

/// Convert EXIF "YYYY:MM:DD HH:MM:SS" / "YYYY-MM-DD HH:MM:SS" into ISO-8601 UTC-like sortable text.
fn normalize_exif_date(raw: &str) -> Option<String> {
    let trimmed = raw.trim();
    for fmt in ["%Y:%m:%d %H:%M:%S", "%Y-%m-%d %H:%M:%S", "%Y:%m:%d %H:%M:%S%.f"] {
        if let Ok(dt) = NaiveDateTime::parse_from_str(trimmed, fmt) {
            return Some(dt.format("%Y-%m-%dT%H:%M:%SZ").to_string());
        }
    }
    None
}
