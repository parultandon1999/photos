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
