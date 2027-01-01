use crate::filesystem::validate_existing_file;
use crate::image_engine::bg_remove::{
    encode_rgba_png, try_remove_background, BgRemoveOptions,
};
use crate::image_engine::inpaint::{blur_brush_strokes, inpaint_brush_strokes, BrushStroke};
use crate::image_engine::onnx_bg::{
    delete_model, download_rmbg_model, find_installed_model, get_model_status, import_local_model,
    remove_background_onnx, BgModelStatus,
};
use crate::image_engine::onnx_lama::{
    delete_lama_model, download_lama_model, find_installed_lama, get_lama_status,
    import_local_lama, inpaint_with_lama_onnx,
};
use crate::image_engine::pro_editor::{
    analyze_auto_enhance, decode_for_editing, AutoEnhanceSuggestion,
};
use std::path::PathBuf;
use tauri::ipc::Response;
use tauri::{AppHandle, Manager};

#[tauri::command]
pub async fn auto_enhance_image(
    path: String,
    orientation: Option<u32>,
) -> Result<AutoEnhanceSuggestion, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let validated = validate_existing_file(&path)?;
        let img = decode_for_editing(&validated, orientation, Some(1024))
            .map_err(|e| e.to_string())?;
        Ok(analyze_auto_enhance(&img))
    })
    .await
    .map_err(|e| format!("Auto enhance task failed: {e}"))?
}

/// Automatically uses real local ONNX AI (RMBG-1.4) when installed, otherwise falls back safely
/// to the edge-aware algorithmic remover.
#[tauri::command]
pub async fn apply_background_remove(
    app: AppHandle,
    path: String,
    orientation: Option<u32>,
    options: BgRemoveOptions,
) -> Result<Response, String> {
    let data_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app data dir: {e}"))?;

    let bytes = tauri::async_runtime::spawn_blocking(move || {
        let validated = validate_existing_file(&path)?;
        let img = decode_for_editing(&validated, orientation, Some(2048))
            .map_err(|e| e.to_string())?;

        let cutout = if let Some(model_path) = find_installed_model(&data_dir) {
            remove_background_onnx(&img, &model_path, &options)?
        } else {
            try_remove_background(&img, &options)?
        };
        encode_rgba_png(&cutout).map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| format!("Background remove task failed: {e}"))??;

    Ok(Response::new(bytes))
}

#[tauri::command]
pub fn get_bg_model_status(app: AppHandle) -> Result<BgModelStatus, String> {
    let data_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app data dir: {e}"))?;
    Ok(get_model_status(&data_dir))
}

#[tauri::command]
pub async fn download_bg_model(
    app: AppHandle,
    full_precision: bool,
) -> Result<BgModelStatus, String> {
    let data_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app data dir: {e}"))?;
    let app_clone = app.clone();
    tauri::async_runtime::spawn_blocking(move || {
        download_rmbg_model(&app_clone, &data_dir, full_precision)
    })
    .await
    .map_err(|e| format!("Download task failed: {e}"))?
}

#[tauri::command]
pub fn delete_bg_model(app: AppHandle) -> Result<BgModelStatus, String> {
    let data_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app data dir: {e}"))?;
    delete_model(&data_dir)?;
    Ok(get_model_status(&data_dir))
}

#[tauri::command]
pub fn import_bg_model(app: AppHandle, source_path: String) -> Result<BgModelStatus, String> {
    let data_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app data dir: {e}"))?;
    import_local_model(&data_dir, &PathBuf::from(source_path.trim()))
}

#[tauri::command]
pub async fn apply_brush_erase(
    app: AppHandle,
    path: String,
    orientation: Option<u32>,
    strokes: Vec<BrushStroke>,
) -> Result<Response, String> {
    let data_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app data dir: {e}"))?;

    let bytes = tauri::async_runtime::spawn_blocking(move || {
        let validated = validate_existing_file(&path)?;
        let img = decode_for_editing(&validated, orientation, Some(2048))
            .map_err(|e| e.to_string())?;
        let cleaned = if let Some(lama_path) = find_installed_lama(&data_dir) {
            inpaint_with_lama_onnx(&img, &strokes, &lama_path)?
        } else {
            inpaint_brush_strokes(&img, &strokes)
        };
        encode_rgba_png(&cleaned).map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| format!("Brush erase task failed: {e}"))??;

    Ok(Response::new(bytes))
}

#[tauri::command]
pub fn get_lama_model_status(app: AppHandle) -> Result<BgModelStatus, String> {
    let data_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app data dir: {e}"))?;
    Ok(get_lama_status(&data_dir))
}

#[tauri::command]
pub async fn download_lama_onnx_model(app: AppHandle) -> Result<BgModelStatus, String> {
    let data_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app data dir: {e}"))?;
    let app_clone = app.clone();
    tauri::async_runtime::spawn_blocking(move || download_lama_model(&app_clone, &data_dir))
        .await
        .map_err(|e| format!("LaMa download task failed: {e}"))?
}

#[tauri::command]
pub fn delete_lama_onnx_model(app: AppHandle) -> Result<BgModelStatus, String> {
    let data_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app data dir: {e}"))?;
    delete_lama_model(&data_dir)?;
    Ok(get_lama_status(&data_dir))
}

#[tauri::command]
pub fn import_lama_onnx_model(app: AppHandle, source_path: String) -> Result<BgModelStatus, String> {
    let data_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app data dir: {e}"))?;
    import_local_lama(&data_dir, &PathBuf::from(source_path.trim()))
}

#[tauri::command]
pub fn has_lama_onnx_model(app: AppHandle) -> bool {
    app.path()
        .app_data_dir()
        .map(|d| find_installed_lama(&d).is_some())
        .unwrap_or(false)
}

#[tauri::command]
pub async fn apply_brush_blur(
    path: String,
    orientation: Option<u32>,
    strokes: Vec<BrushStroke>,
    sigma: f32,
) -> Result<Response, String> {
    let bytes = tauri::async_runtime::spawn_blocking(move || {
        let validated = validate_existing_file(&path)?;
        let img = decode_for_editing(&validated, orientation, Some(2048))
            .map_err(|e| e.to_string())?;
        let blurred = blur_brush_strokes(&img, &strokes, sigma);
        encode_rgba_png(&blurred).map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| format!("Brush blur task failed: {e}"))??;

    Ok(Response::new(bytes))
}

#[tauri::command]
pub fn has_optional_onnx_model(app: AppHandle) -> bool {
    app.path()
        .app_data_dir()
        .map(|d| find_installed_model(&d).is_some())
        .unwrap_or(false)
}
