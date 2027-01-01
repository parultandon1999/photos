use crate::filesystem::validate_existing_file;
use crate::image_engine::bg_remove::{check_optional_onnx_model, encode_rgba_png, try_remove_background, BgRemoveOptions};
use crate::image_engine::inpaint::{blur_brush_strokes, inpaint_brush_strokes, BrushStroke};
use crate::image_engine::pro_editor::{analyze_auto_enhance, decode_for_editing, AutoEnhanceSuggestion};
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

#[tauri::command]
pub async fn apply_background_remove(
    path: String,
    orientation: Option<u32>,
    options: BgRemoveOptions,
) -> Result<Response, String> {
    let bytes = tauri::async_runtime::spawn_blocking(move || {
        let validated = validate_existing_file(&path)?;
        let img = decode_for_editing(&validated, orientation, Some(2048))
            .map_err(|e| e.to_string())?;
        let cutout = try_remove_background(&img, &options)?;
        encode_rgba_png(&cutout).map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| format!("Background remove task failed: {e}"))??;

    Ok(Response::new(bytes))
}

#[tauri::command]
pub async fn apply_brush_erase(
    path: String,
    orientation: Option<u32>,
    strokes: Vec<BrushStroke>,
) -> Result<Response, String> {
    let bytes = tauri::async_runtime::spawn_blocking(move || {
        let validated = validate_existing_file(&path)?;
        let img = decode_for_editing(&validated, orientation, Some(2048))
            .map_err(|e| e.to_string())?;
        let cleaned = inpaint_brush_strokes(&img, &strokes);
        encode_rgba_png(&cleaned).map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| format!("Brush erase task failed: {e}"))??;

    Ok(Response::new(bytes))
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
        .map(|d| check_optional_onnx_model(&d))
        .unwrap_or(false)
}
