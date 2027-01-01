use crate::filesystem::{list_sibling_images as fs_list_siblings, validate_existing_file};
use crate::image_engine::decoder::HistogramData;
use crate::image_engine::formats::FormatDescriptor;
use crate::image_engine::{
    decode_image_preview, extract_image_histogram, list_supported_formats,
};
use crate::metadata::{inspect_image as meta_inspect_image, ImageInspection};
use tauri::ipc::Response;

#[tauri::command]
pub fn get_supported_formats() -> Vec<FormatDescriptor> {
    list_supported_formats()
}

#[tauri::command]
pub async fn inspect_image(path: String) -> Result<ImageInspection, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let validated = validate_existing_file(&path)?;
        meta_inspect_image(&validated)
    })
    .await
    .map_err(|err| format!("Image inspection task failed: {err}"))?
}

/// Returns PNG bytes directly via Tauri IPC binary Response (no base64 bloat).
#[tauri::command]
pub async fn decode_image(
    path: String,
    orientation: Option<u32>,
    max_dimension: Option<u32>,
) -> Result<Response, String> {
    let bytes = tauri::async_runtime::spawn_blocking(move || {
        let validated = validate_existing_file(&path)?;
        let max_dim = max_dimension.map(|v| v.clamp(128, 8192));
        let (png_bytes, _meta) = decode_image_preview(&validated, orientation, max_dim)
            .map_err(|err| err.to_string())?;
        Ok::<Vec<u8>, String>(png_bytes)
    })
    .await
    .map_err(|err| format!("Image decode task failed: {err}"))??;

    Ok(Response::new(bytes))
}

#[tauri::command]
pub async fn get_image_histogram(
    path: String,
    orientation: Option<u32>,
) -> Result<HistogramData, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let validated = validate_existing_file(&path)?;
        extract_image_histogram(&validated, orientation).map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| format!("Histogram task failed: {err}"))?
}

#[tauri::command]
pub async fn list_sibling_images(path: String) -> Result<Vec<String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let validated = validate_existing_file(&path)?;
        fs_list_siblings(&validated)
    })
    .await
    .map_err(|err| format!("Sibling scan task failed: {err}"))?
}
