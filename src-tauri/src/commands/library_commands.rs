use crate::database::models::{LibraryFolder, LibraryQuery, LibraryQueryResult, LibraryStats};
use crate::database::Database;
use crate::services::indexer::scan_folder;
use crate::services::watcher::FolderWatcher;
use crate::services::ScanController;
use crate::thumbnails::{cache_size_bytes, clear_cache, compute_thumb_key, get_or_generate_thumbnail};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use tauri::ipc::Response;
use tauri::{AppHandle, Manager, State};

pub struct AppState {
    pub db: Arc<Database>,
    pub scan_controller: ScanController,
    pub thumb_cache_dir: PathBuf,
    pub watcher: Arc<FolderWatcher>,
    pub startup_file: Mutex<Option<String>>,
}

#[tauri::command]
pub async fn add_library_folder(
    app: AppHandle,
    state: State<'_, AppState>,
    path: String,
) -> Result<LibraryFolder, String> {
    let trimmed = path.trim().to_string();
    let folder_path = PathBuf::from(&trimmed);
    if !folder_path.exists() || !folder_path.is_dir() {
        return Err(format!("Folder does not exist: {trimmed}"));
    }

    let label = folder_path
        .file_name()
        .map(|s| s.to_string_lossy().into_owned())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| trimmed.clone());

    let folder = state.db.add_or_get_folder(&trimmed, &label)?;
    state.watcher.sync_folders(&state.db);

    // Spawn background incremental indexing task without blocking UI.
    let db = Arc::clone(&state.db);
    let controller = state.scan_controller.clone();
    controller.reset();
    let cancel = controller.flag();
    let folder_clone = folder.clone();
    let app_clone = app.clone();

    tauri::async_runtime::spawn_blocking(move || {
        let _ = scan_folder(
            &app_clone,
            &db,
            folder_clone.id,
            &PathBuf::from(&folder_clone.path),
            &folder_clone.label,
            &cancel,
        );
    });

    Ok(folder)
}

#[tauri::command]
pub fn list_library_folders(state: State<'_, AppState>) -> Result<Vec<LibraryFolder>, String> {
    state.db.list_folders()
}

#[tauri::command]
pub fn remove_library_folder(state: State<'_, AppState>, folder_id: i64) -> Result<(), String> {
    state.db.remove_folder(folder_id)?;
    state.watcher.sync_folders(&state.db);
    Ok(())
}

#[tauri::command]
pub fn rescan_folder(
    app: AppHandle,
    state: State<'_, AppState>,
    folder_id: i64,
) -> Result<(), String> {
    let folder = state
        .db
        .get_folder(folder_id)?
        .ok_or_else(|| format!("Folder {folder_id} not found"))?;

    let db = Arc::clone(&state.db);
    let controller = state.scan_controller.clone();
    controller.reset();
    let cancel = controller.flag();

    tauri::async_runtime::spawn_blocking(move || {
        let _ = scan_folder(
            &app,
            &db,
            folder.id,
            &PathBuf::from(&folder.path),
            &folder.label,
            &cancel,
        );
    });

    Ok(())
}

#[tauri::command]
pub fn rescan_all_folders(app: AppHandle, state: State<'_, AppState>) -> Result<(), String> {
    let folders = state.db.list_folders()?;
    let db = Arc::clone(&state.db);
    let controller = state.scan_controller.clone();
    controller.reset();
    let cancel = controller.flag();

    tauri::async_runtime::spawn_blocking(move || {
        for folder in folders {
            if cancel.load(std::sync::atomic::Ordering::Relaxed) {
                break;
            }
            let _ = scan_folder(
                &app,
                &db,
                folder.id,
                &PathBuf::from(&folder.path),
                &folder.label,
                &cancel,
            );
        }
    });

    Ok(())
}

#[tauri::command]
pub fn cancel_library_scan(state: State<'_, AppState>) {
    state.scan_controller.cancel();
}

#[tauri::command]
pub async fn query_library_items(
    state: State<'_, AppState>,
    query: LibraryQuery,
) -> Result<LibraryQueryResult, String> {
    let db = Arc::clone(&state.db);
    tauri::async_runtime::spawn_blocking(move || db.query_items(&query))
        .await
        .map_err(|err| format!("Library query task failed: {err}"))?
}

#[tauri::command]
pub async fn get_library_stats(state: State<'_, AppState>) -> Result<LibraryStats, String> {
    let db = Arc::clone(&state.db);
    let cache_dir = state.thumb_cache_dir.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let thumb_bytes = cache_size_bytes(&cache_dir);
        db.get_stats(thumb_bytes)
    })
    .await
    .map_err(|err| format!("Library stats task failed: {err}"))?
}

#[tauri::command]
pub async fn get_thumbnail(
    state: State<'_, AppState>,
    item_id: i64,
) -> Result<Response, String> {
    let db = Arc::clone(&state.db);
    let cache_dir = state.thumb_cache_dir.clone();

    let (bytes, _mime) = tauri::async_runtime::spawn_blocking(move || {
        let item = db
            .get_media_by_id(item_id)?
            .ok_or_else(|| format!("Media item {item_id} not found"))?;

        let thumb_key = item.thumb_key.unwrap_or_else(|| {
            compute_thumb_key(&item.path, item.size_bytes, item.modified_at.as_deref())
        });

        get_or_generate_thumbnail(
            &cache_dir,
            &PathBuf::from(&item.path),
            &thumb_key,
            item.orientation,
            item.has_alpha,
        )
        .map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| format!("Thumbnail task failed: {err}"))??;

    Ok(Response::new(bytes))
}

#[tauri::command]
pub async fn clear_thumbnail_cache(state: State<'_, AppState>) -> Result<u64, String> {
    let cache_dir = state.thumb_cache_dir.clone();
    tauri::async_runtime::spawn_blocking(move || clear_cache(&cache_dir))
        .await
        .map_err(|err| format!("Cache clear task failed: {err}"))?
}

pub fn init_app_state(app: &AppHandle) -> Result<AppState, String> {
    let data_dir = app
        .path()
        .app_data_dir()
        .map_err(|err| format!("Failed to resolve app data dir: {err}"))?;
    let db_path = data_dir.join("photos_library.sqlite3");
    let db = Arc::new(Database::open(&db_path)?);

    let cache_dir = app
        .path()
        .app_cache_dir()
        .map_err(|err| format!("Failed to resolve app cache dir: {err}"))?
        .join("thumbnails");

    let scan_controller = ScanController::default();
    let watcher = FolderWatcher::start(app.clone(), Arc::clone(&db), scan_controller.clone());

    // First-run discovery: automatically find and index Windows Pictures folders
    // (including OneDrive\Pictures if present) so photos appear immediately on launch.
    if db.list_folders().map(|f| f.is_empty()).unwrap_or(false) {
        let defaults = discover_default_picture_dirs(app);
        let mut added = Vec::new();
        for dir in defaults {
            let label = dir
                .file_name()
                .map(|s| s.to_string_lossy().into_owned())
                .filter(|s| !s.is_empty())
                .unwrap_or_else(|| "Pictures".to_string());
            let dir_str = dir.to_string_lossy().into_owned();
            if let Ok(folder) = db.add_or_get_folder(&dir_str, &label) {
                added.push(folder);
            }
        }
        if !added.is_empty() {
            watcher.sync_folders(&db);
            let db_bg = Arc::clone(&db);
            let cancel = scan_controller.flag();
            let app_bg = app.clone();
            tauri::async_runtime::spawn_blocking(move || {
                // Brief pause so the WebView finishes mounting progress listeners.
                std::thread::sleep(std::time::Duration::from_millis(650));
                for folder in added {
                    if cancel.load(std::sync::atomic::Ordering::Relaxed) {
                        break;
                    }
                    let _ = scan_folder(
                        &app_bg,
                        &db_bg,
                        folder.id,
                        &PathBuf::from(&folder.path),
                        &folder.label,
                        &cancel,
                    );
                }
            });
        }
    }

    let cwd = std::env::current_dir().ok();
    let startup_file = extract_image_arg_with_cwd(std::env::args().skip(1), cwd.as_deref());

    Ok(AppState {
        db,
        scan_controller,
        thumb_cache_dir: cache_dir,
        watcher,
        startup_file: Mutex::new(startup_file),
    })
}

/// Automatically add and scan the parent folder of an opened image if it isn't
/// already covered by an indexed folder (skips drive roots and bare user home).
#[tauri::command]
pub async fn auto_index_image_folder(
    app: AppHandle,
    state: State<'_, AppState>,
    image_path: String,
) -> Result<Option<LibraryFolder>, String> {
    let img_path = PathBuf::from(image_path.trim());
    let Some(parent) = img_path.parent().map(|p| p.to_path_buf()) else {
        return Ok(None);
    };
    if !parent.exists() || !parent.is_dir() || !is_safe_auto_index_dir(&parent) {
        return Ok(None);
    }

    let existing = state.db.list_folders()?;
    let norm_parent = normalize_dir_for_compare(&parent);
    let already_covered = existing.iter().any(|f| {
        let norm_existing = normalize_dir_for_compare(Path::new(&f.path));
        norm_parent == norm_existing || norm_parent.starts_with(&format!("{norm_existing}\\"))
    });
    if already_covered {
        return Ok(None);
    }

    let parent_str = parent.to_string_lossy().into_owned();
    let label = parent
        .file_name()
        .map(|s| s.to_string_lossy().into_owned())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| parent_str.clone());

    let folder = state.db.add_or_get_folder(&parent_str, &label)?;
    state.watcher.sync_folders(&state.db);

    let db = Arc::clone(&state.db);
    let controller = state.scan_controller.clone();
    controller.reset();
    let cancel = controller.flag();
    let folder_clone = folder.clone();
    let app_clone = app.clone();

    tauri::async_runtime::spawn_blocking(move || {
        let _ = scan_folder(
            &app_clone,
            &db,
            folder_clone.id,
            &PathBuf::from(&folder_clone.path),
            &folder_clone.label,
            &cancel,
        );
    });

    Ok(Some(folder))
}

fn normalize_dir_for_compare(path: &Path) -> String {
    let resolved = std::fs::canonicalize(path).unwrap_or_else(|_| path.to_path_buf());
    let s = resolved.to_string_lossy().replace('/', "\\");
    let stripped = s.strip_prefix("\\\\?\\").unwrap_or(&s);
    stripped.trim_end_matches('\\').to_lowercase()
}

fn is_safe_auto_index_dir(dir: &Path) -> bool {
    // Reject bare drive roots like `C:\`
    let mut comps = dir.components().peekable();
    let count = dir.components().count();
    if count <= 2 {
        return false;
    }
    let _ = comps.next();
    // Reject bare user home directory (`C:\Users\<name>`)
    if let Ok(home) = std::env::var("USERPROFILE") {
        if normalize_dir_for_compare(dir) == normalize_dir_for_compare(Path::new(&home)) {
            return false;
        }
    }
    true
}

fn discover_default_picture_dirs(app: &AppHandle) -> Vec<PathBuf> {
    let mut candidates: Vec<PathBuf> = Vec::new();
    if let Ok(pic) = app.path().picture_dir() {
        candidates.push(pic);
    }
    if let Ok(profile) = std::env::var("USERPROFILE") {
        let base = PathBuf::from(profile);
        candidates.push(base.join("Pictures"));
        candidates.push(base.join("OneDrive").join("Pictures"));
    }
    for env_key in ["OneDrive", "OneDriveConsumer", "OneDriveCommercial"] {
        if let Ok(od) = std::env::var(env_key) {
            candidates.push(PathBuf::from(od).join("Pictures"));
        }
    }

    let mut seen = std::collections::HashSet::new();
    let mut result = Vec::new();
    for dir in candidates {
        if dir.exists() && dir.is_dir() && is_safe_auto_index_dir(&dir) {
            let key = normalize_dir_for_compare(&dir);
            if seen.insert(key) {
                result.push(dir);
            }
        }
    }
    result
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn safe_auto_index_rejects_drive_root_and_accepts_subfolders() {
        assert!(!is_safe_auto_index_dir(Path::new("C:\\")));
        assert!(is_safe_auto_index_dir(Path::new("C:\\Users\\Alice\\Pictures")));
        assert!(is_safe_auto_index_dir(Path::new("D:\\Photos\\Vacation")));
    }

    #[test]
    fn normalize_dir_strips_trailing_slashes_and_case() {
        assert_eq!(
            normalize_dir_for_compare(Path::new("C:/Photos/Trips/")),
            normalize_dir_for_compare(Path::new("c:\\photos\\trips"))
        );
    }

    #[test]
    fn extract_image_arg_resolves_relative_path_against_cwd() {
        let root = std::env::temp_dir().join("photos_arg_cwd_test");
        let _ = std::fs::remove_dir_all(&root);
        std::fs::create_dir_all(&root).expect("create temp dir");
        let img = root.join("sample.jpg");
        std::fs::write(&img, b"x").expect("write temp file");

        let found = extract_image_arg_with_cwd(
            vec!["--flag".to_string(), "sample.jpg".to_string()],
            Some(&root),
        );
        assert_eq!(found, Some(img.to_string_lossy().into_owned()));

        let _ = std::fs::remove_dir_all(&root);
    }
}

/// Extract the first CLI argument that points to an existing local file (for Open With / Explorer),
/// resolving relative paths against `cwd` when supplied.
pub fn extract_image_arg_with_cwd<I: IntoIterator<Item = String>>(
    args: I,
    cwd: Option<&Path>,
) -> Option<String> {
    for arg in args {
        let trimmed = arg.trim().trim_matches('"');
        if trimmed.is_empty() || trimmed.starts_with('-') {
            continue;
        }
        let raw_path = PathBuf::from(trimmed);
        let candidate = if raw_path.is_absolute() {
            raw_path
        } else if let Some(base) = cwd {
            base.join(raw_path)
        } else {
            raw_path
        };
        if candidate.exists() && candidate.is_file() {
            let resolved = std::fs::canonicalize(&candidate).unwrap_or(candidate);
            let s = resolved.to_string_lossy().into_owned();
            let clean = s.strip_prefix("\\\\?\\").unwrap_or(&s).to_string();
            return Some(clean);
        }
    }
    None
}

/// Extract the first CLI argument that points to an existing local file (for Open With / Explorer).
pub fn extract_image_arg<I: IntoIterator<Item = String>>(args: I) -> Option<String> {
    extract_image_arg_with_cwd(args, None)
}
