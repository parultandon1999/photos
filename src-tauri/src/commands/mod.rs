pub mod advanced_commands;
pub mod extra_commands;
pub mod image_commands;
pub mod library_commands;
pub mod org_commands;
pub mod pro_editor_commands;
pub mod system_commands;

use crate::settings::{self, AppSettings};
use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppInfo {
    pub name: String,
    pub version: String,
    pub phase: String,
    pub platform: String,
    pub arch: String,
    pub config_path: String,
}

#[tauri::command]
pub fn get_app_info(app: tauri::AppHandle) -> Result<AppInfo, String> {
    let config_path = settings::settings_file_path(&app)?
        .to_string_lossy()
        .into_owned();

    Ok(AppInfo {
        name: "Photos".to_string(),
        version: app.package_info().version.to_string(),
        phase: "Production Ready".to_string(),
        platform: std::env::consts::OS.to_string(),
        arch: std::env::consts::ARCH.to_string(),
        config_path,
    })
}

#[tauri::command]
pub fn load_settings(app: tauri::AppHandle) -> Result<AppSettings, String> {
    let path = settings::settings_file_path(&app)?;
    Ok(settings::load_from_path(&path))
}

#[tauri::command]
pub fn save_settings(
    app: tauri::AppHandle,
    settings: AppSettings,
) -> Result<AppSettings, String> {
    let path = settings::settings_file_path(&app)?;
    settings::save_to_path(&path, &settings)
}
