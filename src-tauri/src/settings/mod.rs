use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use tauri::Manager;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ThemeMode {
    Light,
    Dark,
    System,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum DensityMode {
    Compact,
    Comfortable,
    Spacious,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ViewMode {
    Grid,
    List,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum SortField {
    Date,
    Name,
    Size,
    Resolution,
    Format,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum SortDirection {
    Asc,
    Desc,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct AppSettings {
    pub theme: ThemeMode,
    pub density: DensityMode,
    pub thumbnail_size: u32,
    pub default_view_mode: ViewMode,
    pub default_sort_field: SortField,
    pub default_sort_direction: SortDirection,
    pub reduced_motion: bool,
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            theme: ThemeMode::Light,
            density: DensityMode::Comfortable,
            thumbnail_size: 220,
            default_view_mode: ViewMode::Grid,
            default_sort_field: SortField::Date,
            default_sort_direction: SortDirection::Desc,
            reduced_motion: false,
        }
    }
}

impl AppSettings {
    /// Ensure persisted values always stay within valid bounds.
    pub fn sanitized(mut self) -> Self {
        self.thumbnail_size = self.thumbnail_size.clamp(120, 360);
        self
    }
}

pub fn settings_file_path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_config_dir()
        .map_err(|err| format!("Failed to resolve app config directory: {err}"))?;
    Ok(dir.join("settings.json"))
}

pub fn load_from_path(path: &Path) -> AppSettings {
    let Ok(contents) = fs::read_to_string(path) else {
        return AppSettings::default();
    };
    serde_json::from_str::<AppSettings>(&contents)
        .map(AppSettings::sanitized)
        .unwrap_or_default()
}

pub fn save_to_path(path: &Path, settings: &AppSettings) -> Result<AppSettings, String> {
    let sanitized = settings.clone().sanitized();
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)
            .map_err(|err| format!("Failed to create config directory: {err}"))?;
    }

    let json = serde_json::to_string_pretty(&sanitized)
        .map_err(|err| format!("Failed to serialize settings: {err}"))?;

    // Atomic write: write to temp file in the same directory then rename.
    let tmp_path = path.with_extension("json.tmp");
    fs::write(&tmp_path, json).map_err(|err| format!("Failed to write temp settings: {err}"))?;
    if let Err(err) = fs::rename(&tmp_path, path) {
        let _ = fs::remove_file(&tmp_path);
        return Err(format!("Failed to finalize settings file: {err}"));
    }

    Ok(sanitized)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sanitizes_thumbnail_size_bounds() {
        let low = AppSettings {
            thumbnail_size: 10,
            ..AppSettings::default()
        }
        .sanitized();
        assert_eq!(low.thumbnail_size, 120);

        let high = AppSettings {
            thumbnail_size: 999,
            ..AppSettings::default()
        }
        .sanitized();
        assert_eq!(high.thumbnail_size, 360);
    }

    #[test]
    fn round_trips_settings_atomically() {
        let temp_dir = std::env::temp_dir().join("photos_settings_test");
        let path = temp_dir.join("settings.json");
        let _ = fs::remove_dir_all(&temp_dir);

        let input = AppSettings {
            theme: ThemeMode::Dark,
            density: DensityMode::Compact,
            thumbnail_size: 260,
            default_view_mode: ViewMode::List,
            default_sort_field: SortField::Name,
            default_sort_direction: SortDirection::Asc,
            reduced_motion: true,
        };

        let saved = save_to_path(&path, &input).expect("save should succeed");
        let loaded = load_from_path(&path);
        assert_eq!(saved.thumbnail_size, loaded.thumbnail_size);
        assert!(loaded.reduced_motion);
        assert!(matches!(loaded.theme, ThemeMode::Dark));

        let _ = fs::remove_dir_all(&temp_dir);
    }
}
