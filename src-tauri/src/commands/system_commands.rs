use crate::commands::library_commands::AppState;
use crate::services::windows_integration::{self, WindowsIntegrationStatus};
use tauri::State;

#[tauri::command]
pub fn take_startup_file(state: State<'_, AppState>) -> Option<String> {
    state
        .startup_file
        .lock()
        .ok()
        .and_then(|mut guard| guard.take())
}

#[tauri::command]
pub fn get_windows_integration_status() -> WindowsIntegrationStatus {
    windows_integration::get_status()
}

#[tauri::command]
pub fn register_windows_integration() -> Result<WindowsIntegrationStatus, String> {
    windows_integration::register_current_user()?;
    Ok(windows_integration::get_status())
}

#[tauri::command]
pub fn unregister_windows_integration() -> Result<WindowsIntegrationStatus, String> {
    windows_integration::unregister_current_user()?;
    Ok(windows_integration::get_status())
}

#[tauri::command]
pub fn open_windows_default_apps() -> Result<(), String> {
    windows_integration::open_default_apps_settings()
}

#[tauri::command]
pub async fn copy_image_to_clipboard(path: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let validated = crate::filesystem::validate_existing_file(&path)?;
        crate::services::windows_actions::copy_image_to_clipboard(&validated)
    })
    .await
    .map_err(|err| format!("Clipboard task failed: {err}"))?
}

#[tauri::command]
pub async fn set_as_wallpaper(
    state: State<'_, AppState>,
    path: String,
) -> Result<(), String> {
    let cache_dir = state.thumb_cache_dir.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let validated = crate::filesystem::validate_existing_file(&path)?;
        crate::services::windows_actions::set_desktop_wallpaper(&validated, &cache_dir)
    })
    .await
    .map_err(|err| format!("Wallpaper task failed: {err}"))?
}

#[tauri::command]
pub async fn print_image(
    state: State<'_, AppState>,
    path: String,
) -> Result<(), String> {
    let cache_dir = state.thumb_cache_dir.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let validated = crate::filesystem::validate_existing_file(&path)?;
        crate::services::windows_actions::print_image_native(&validated, &cache_dir)
    })
    .await
    .map_err(|err| format!("Print task failed: {err}"))?
}
