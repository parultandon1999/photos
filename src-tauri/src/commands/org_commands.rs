use crate::commands::library_commands::AppState;
use crate::database::models::{Album, SmartCollectionCounts};
use crate::filesystem::ops::{move_to_trash, rename_file_safely, reveal_in_file_manager};
use std::path::PathBuf;
use tauri::State;

#[tauri::command]
pub fn set_favorite(
    state: State<'_, AppState>,
    item_id: i64,
    is_favorite: bool,
) -> Result<bool, String> {
    state.db.set_favorite(item_id, is_favorite)
}

#[tauri::command]
pub fn toggle_favorite_by_path(
    state: State<'_, AppState>,
    path: String,
) -> Result<Option<bool>, String> {
    state.db.toggle_favorite_by_path(&path)
}

#[tauri::command]
pub fn create_album(state: State<'_, AppState>, name: String) -> Result<Album, String> {
    state.db.create_album(&name)
}

#[tauri::command]
pub fn rename_album(
    state: State<'_, AppState>,
    album_id: i64,
    name: String,
) -> Result<(), String> {
    state.db.rename_album(album_id, &name)
}

#[tauri::command]
pub fn delete_album(state: State<'_, AppState>, album_id: i64) -> Result<(), String> {
    state.db.delete_album(album_id)
}

#[tauri::command]
pub fn list_albums(state: State<'_, AppState>) -> Result<Vec<Album>, String> {
    state.db.list_albums()
}

#[tauri::command]
pub fn add_items_to_album(
    state: State<'_, AppState>,
    album_id: i64,
    item_ids: Vec<i64>,
) -> Result<usize, String> {
    state.db.add_items_to_album(album_id, &item_ids)
}

#[tauri::command]
pub fn remove_items_from_album(
    state: State<'_, AppState>,
    album_id: i64,
    item_ids: Vec<i64>,
) -> Result<(), String> {
    state.db.remove_items_from_album(album_id, &item_ids)
}

#[tauri::command]
pub fn get_smart_collection_counts(
    state: State<'_, AppState>,
) -> Result<SmartCollectionCounts, String> {
    state.db.get_smart_collection_counts()
}

#[tauri::command]
pub fn reveal_file(path: String) -> Result<(), String> {
    reveal_in_file_manager(&PathBuf::from(path.trim()))
}

#[tauri::command]
pub fn rename_media_file(
    state: State<'_, AppState>,
    item_id: i64,
    new_name: String,
) -> Result<String, String> {
    let item = state
        .db
        .get_media_by_id(item_id)?
        .ok_or_else(|| format!("Media item {item_id} not found"))?;
    let current = PathBuf::from(&item.path);
    let updated = rename_file_safely(&current, &new_name)?;
    let updated_str = updated.to_string_lossy().into_owned();
    let final_name = updated
        .file_name()
        .map(|s| s.to_string_lossy().into_owned())
        .unwrap_or(new_name);
    let final_ext = updated
        .extension()
        .map(|s| s.to_string_lossy().to_ascii_lowercase())
        .unwrap_or_default();

    state
        .db
        .update_media_path_and_name(item_id, &updated_str, &final_name, &final_ext)?;
    Ok(updated_str)
}

#[tauri::command]
pub fn trash_media_file(state: State<'_, AppState>, item_id: i64) -> Result<(), String> {
    let item = state
        .db
        .get_media_by_id(item_id)?
        .ok_or_else(|| format!("Media item {item_id} not found"))?;
    let path = PathBuf::from(&item.path);
    move_to_trash(&path)?;
    state.db.delete_media_row(item_id)?;
    Ok(())
}

/// Move any image/video file to the OS Recycle Bin by disk path (works even in standalone viewer mode
/// before or without indexing). Also removes the SQLite row if indexed.
#[tauri::command]
pub fn trash_file_by_path(state: State<'_, AppState>, path: String) -> Result<(), String> {
    let trimmed = path.trim();
    let file_path = PathBuf::from(trimmed);
    move_to_trash(&file_path)?;
    let _ = state.db.delete_media_row_by_path(trimmed);
    Ok(())
}

/// Rename any image/video file safely by disk path without overwriting existing files.
/// Also updates the SQLite row if indexed.
#[tauri::command]
pub fn rename_file_by_path(
    state: State<'_, AppState>,
    path: String,
    new_name: String,
) -> Result<String, String> {
    let old_trimmed = path.trim();
    let current = PathBuf::from(old_trimmed);
    let updated = rename_file_safely(&current, &new_name)?;
    let updated_str = updated.to_string_lossy().into_owned();
    let final_name = updated
        .file_name()
        .map(|s| s.to_string_lossy().into_owned())
        .unwrap_or(new_name);
    let final_ext = updated
        .extension()
        .map(|s| s.to_string_lossy().to_ascii_lowercase())
        .unwrap_or_default();
    let _ = state
        .db
        .update_media_path_and_name_by_path(old_trimmed, &updated_str, &final_name, &final_ext);
    Ok(updated_str)
}
