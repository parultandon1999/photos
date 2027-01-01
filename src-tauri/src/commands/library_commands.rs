use crate::database::models::{LibraryFolder, LibraryQuery, LibraryQueryResult, LibraryStats};
use crate::database::Database;
use crate::services::indexer::scan_folder;
use crate::services::watcher::FolderWatcher;
use crate::services::ScanController;
use crate::thumbnails::{cache_size_bytes, clear_cache, compute_thumb_key, get_or_generate_thumbnail};
use std::path::PathBuf;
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

    let startup_file = extract_image_arg(std::env::args().skip(1));

    Ok(AppState {
        db,
        scan_controller,
        thumb_cache_dir: cache_dir,
        watcher,
        startup_file: Mutex::new(startup_file),
    })
}

/// Extract the first CLI argument that points to an existing local file (for Open With / Explorer).
pub fn extract_image_arg<I: IntoIterator<Item = String>>(args: I) -> Option<String> {
    for arg in args {
        let trimmed = arg.trim().trim_matches('"');
        if trimmed.is_empty() || trimmed.starts_with('-') {
            continue;
        }
        let path = PathBuf::from(trimmed);
        if path.exists() && path.is_file() {
            return Some(path.to_string_lossy().into_owned());
        }
    }
    None
}
