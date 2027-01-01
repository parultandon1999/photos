use crate::commands::library_commands::AppState;
use crate::database::models::PeopleCounts;
use crate::filesystem::ops::move_to_trash;
use crate::filesystem::validate_existing_file;
use crate::services::windows_ai::{detect_faces_in_image, extract_text_from_image, OcrResult};
use serde::Serialize;
use std::path::PathBuf;
use std::sync::Arc;
use tauri::ipc::Response;
use tauri::{AppHandle, Emitter, State};

const MAX_RAW_MEDIA_BYTES: u64 = 64 * 1024 * 1024;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FaceScanProgress {
    pub scanned: usize,
    pub total: usize,
    pub found_people: usize,
}

/// Returns original unmodified file bytes (for native animated GIF & APNG playback in WebView2).
#[tauri::command]
pub async fn read_raw_media_bytes(path: String) -> Result<Response, String> {
    let bytes = tauri::async_runtime::spawn_blocking(move || {
        let validated = validate_existing_file(&path)?;
        let len = std::fs::metadata(&validated)
            .map_err(|err| format!("Metadata read failed: {err}"))?
            .len();
        if len > MAX_RAW_MEDIA_BYTES {
            return Err("Animated image exceeds 64 MB playback limit.".to_string());
        }
        std::fs::read(&validated).map_err(|err| format!("Read failed: {err}"))
    })
    .await
    .map_err(|err| format!("Raw media task failed: {err}"))??;

    Ok(Response::new(bytes))
}

#[tauri::command]
pub async fn extract_ocr_text(path: String) -> Result<OcrResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let validated = validate_existing_file(&path)?;
        extract_text_from_image(&validated)
    })
    .await
    .map_err(|err| format!("OCR task failed: {err}"))?
}

#[tauri::command]
pub fn get_people_counts(state: State<'_, AppState>) -> Result<PeopleCounts, String> {
    state.db.get_people_counts()
}

#[tauri::command]
pub fn scan_faces_in_library(app: AppHandle, state: State<'_, AppState>) -> Result<(), String> {
    let db = Arc::clone(&state.db);
    tauri::async_runtime::spawn_blocking(move || {
        let Ok(items) = db.list_unscanned_face_items() else {
            return;
        };
        let total = items.len();
        let mut found_people = 0usize;

        for (idx, (id, path)) in items.into_iter().enumerate() {
            let count = detect_faces_in_image(&PathBuf::from(&path))
                .map(|r| r.count as i64)
                .unwrap_or(-1);
            if count > 0 {
                found_people += 1;
            }
            let _ = db.set_face_count(id, count);

            if (idx + 1) % 5 == 0 || idx + 1 == total {
                let _ = app.emit(
                    "library:face-scan-progress",
                    FaceScanProgress {
                        scanned: idx + 1,
                        total,
                        found_people,
                    },
                );
            }
        }

        let _ = app.emit("library:face-scan-complete", found_people);
    });
    Ok(())
}

#[tauri::command]
pub fn batch_set_favorite(
    state: State<'_, AppState>,
    item_ids: Vec<i64>,
    is_favorite: bool,
) -> Result<(), String> {
    state.db.batch_set_favorite(&item_ids, is_favorite)
}

#[tauri::command]
pub async fn batch_trash_files(
    state: State<'_, AppState>,
    item_ids: Vec<i64>,
) -> Result<usize, String> {
    let db = Arc::clone(&state.db);
    tauri::async_runtime::spawn_blocking(move || {
        let mut trashed = 0usize;
        for id in item_ids {
            if let Ok(Some(item)) = db.get_media_by_id(id) {
                if move_to_trash(&PathBuf::from(&item.path)).is_ok() {
                    let _ = db.delete_media_row(id);
                    trashed += 1;
                }
            }
        }
        Ok(trashed)
    })
    .await
    .map_err(|err| format!("Batch trash task failed: {err}"))?
}

#[tauri::command]
pub async fn batch_export_copies(
    state: State<'_, AppState>,
    item_ids: Vec<i64>,
    dest_dir: String,
) -> Result<usize, String> {
    let db = Arc::clone(&state.db);
    tauri::async_runtime::spawn_blocking(move || {
        let dst = PathBuf::from(dest_dir.trim());
        std::fs::create_dir_all(&dst)
            .map_err(|err| format!("Could not create destination folder: {err}"))?;
        let mut exported = 0usize;
        for id in item_ids {
            if let Ok(Some(item)) = db.get_media_by_id(id) {
                let src = PathBuf::from(&item.path);
                let mut target = dst.join(&item.file_name);
                // Avoid overwriting existing files
                if target.exists() {
                    let stem = src.file_stem().and_then(|s| s.to_str()).unwrap_or("copy");
                    let ext = src.extension().and_then(|s| s.to_str()).unwrap_or("");
                    let mut counter = 1u32;
                    while target.exists() {
                        let next_name = if ext.is_empty() {
                            format!("{stem}_{counter}")
                        } else {
                            format!("{stem}_{counter}.{ext}")
                        };
                        target = dst.join(next_name);
                        counter += 1;
                    }
                }
                if std::fs::copy(&src, &target).is_ok() {
                    exported += 1;
                }
            }
        }
        Ok(exported)
    })
    .await
    .map_err(|err| format!("Batch export task failed: {err}"))?
}
