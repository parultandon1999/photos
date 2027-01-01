use crate::commands::library_commands::AppState;
use crate::database::models::LibraryQuery;
use crate::filesystem::validate_existing_file;
use crate::image_engine::editor::{export_edited_image as engine_export, EditRecipe};
use crate::services::duplicates::{find_exact_duplicates, find_similar_images, DuplicateGroup};
use std::path::PathBuf;
use std::sync::Arc;
use tauri::State;

#[tauri::command]
pub fn load_edit_recipe(
    state: State<'_, AppState>,
    item_id: i64,
) -> Result<Option<EditRecipe>, String> {
    let Some(json) = state.db.load_edit_recipe_json(item_id)? else {
        return Ok(None);
    };
    let recipe = serde_json::from_str::<EditRecipe>(&json)
        .map_err(|err| format!("Invalid stored edit recipe: {err}"))?;
    Ok(Some(recipe))
}

#[tauri::command]
pub fn save_edit_recipe(
    state: State<'_, AppState>,
    item_id: i64,
    recipe: EditRecipe,
) -> Result<(), String> {
    let json = serde_json::to_string(&recipe)
        .map_err(|err| format!("Failed to serialize edit recipe: {err}"))?;
    state.db.save_edit_recipe_json(item_id, &json)
}

#[tauri::command]
pub fn reset_edit_recipe(state: State<'_, AppState>, item_id: i64) -> Result<(), String> {
    state.db.delete_edit_recipe(item_id)
}

#[tauri::command]
pub async fn export_edited_image(
    source_path: String,
    dest_path: String,
    orientation: Option<u32>,
    recipe: EditRecipe,
    format: String,
    quality: u8,
) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let src = validate_existing_file(&source_path)?;
        let dst = PathBuf::from(dest_path.trim());
        if dst.as_os_str().is_empty() {
            return Err("Destination path cannot be empty.".to_string());
        }
        engine_export(&src, &dst, orientation, &recipe, &format, quality)
            .map_err(|err| err.to_string())?;
        Ok(dst.to_string_lossy().into_owned())
    })
    .await
    .map_err(|err| format!("Export task failed: {err}"))?
}

#[tauri::command]
pub async fn find_duplicates(
    state: State<'_, AppState>,
    include_similar: bool,
) -> Result<Vec<DuplicateGroup>, String> {
    let db = Arc::clone(&state.db);
    tauri::async_runtime::spawn_blocking(move || {
        let res = db.query_items(&LibraryQuery {
            limit: Some(10_000),
            offset: Some(0),
            ..Default::default()
        })?;
        let mut groups = find_exact_duplicates(&res.items);
        if include_similar {
            groups.extend(find_similar_images(&res.items, 8));
        }
        Ok(groups)
    })
    .await
    .map_err(|err| format!("Duplicate scan task failed: {err}"))?
}
