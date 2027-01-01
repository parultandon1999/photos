use crate::commands::library_commands::AppState;
use crate::services::motion_photo::{self, MotionPhotoInfo};
use crate::services::windows_integration::{self, WindowsIntegrationStatus};
use std::path::PathBuf;
use std::sync::atomic::{AtomicUsize, Ordering};
use tauri::ipc::Response;
use tauri::{AppHandle, State, WebviewUrl, WebviewWindowBuilder};

static POPOUT_COUNTER: AtomicUsize = AtomicUsize::new(1);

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

#[tauri::command]
pub fn open_in_external_editor(path: String, editor: String) -> Result<(), String> {
    let validated = crate::filesystem::validate_existing_file(&path)?;
    crate::services::windows_actions::open_in_external_editor(&validated, &editor)
}

#[tauri::command]
pub fn save_binary_file(dest_path: String, bytes: Vec<u8>) -> Result<String, String> {
    let dest = PathBuf::from(dest_path.trim());
    if let Some(parent) = dest.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    let tmp = dest.with_extension("frame.tmp");
    std::fs::write(&tmp, bytes).map_err(|e| format!("Failed to write frame: {e}"))?;
    if let Err(e) = std::fs::rename(&tmp, &dest) {
        let _ = std::fs::remove_file(&tmp);
        return Err(format!("Failed to finalize frame file: {e}"));
    }
    Ok(dest.to_string_lossy().into_owned())
}

#[tauri::command]
pub async fn detect_motion_photo(path: String) -> Result<Option<MotionPhotoInfo>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let validated = crate::filesystem::validate_existing_file(&path)?;
        Ok(motion_photo::detect_motion_photo(&validated))
    })
    .await
    .map_err(|e| format!("Motion photo detection failed: {e}"))?
}

#[tauri::command]
pub async fn read_motion_photo_video(path: String) -> Result<Response, String> {
    let bytes = tauri::async_runtime::spawn_blocking(move || {
        let validated = crate::filesystem::validate_existing_file(&path)?;
        motion_photo::extract_embedded_mp4_bytes(&validated)
    })
    .await
    .map_err(|e| format!("Motion video read failed: {e}"))??;
    Ok(Response::new(bytes))
}

pub fn log_launch_error(app: &AppHandle, message: &str) {
    use std::io::Write;
    use tauri::Manager;
    if let Ok(data_dir) = app.path().app_data_dir() {
        let log_dir = data_dir.join("logs");
        if std::fs::create_dir_all(&log_dir).is_ok() {
            let log_path = log_dir.join("launch.log");
            if let Ok(mut file) = std::fs::OpenOptions::new()
                .create(true)
                .append(true)
                .open(log_path)
            {
                let ts = chrono::Local::now().format("%Y-%m-%d %H:%M:%S");
                let _ = writeln!(file, "[{ts}] {message}");
            }
        }
    }
}

pub fn spawn_viewer_window(
    app: &AppHandle,
    path: &std::path::Path,
    is_dark: bool,
) -> Result<(), String> {
    let id = POPOUT_COUNTER.fetch_add(1, Ordering::Relaxed);
    let label = format!("popout-{id}");
    let file_name = path
        .file_name()
        .map(|s| s.to_string_lossy().into_owned())
        .unwrap_or_else(|| "Photos".to_string());
    let path_json = serde_json::to_string(&path.to_string_lossy().into_owned())
        .map_err(|e| format!("Failed to encode path: {e}"))?;
    let init_script = format!("window.__PHOTOS_POPOUT_PATH__ = {path_json};");

    // Always use exact "index.html" asset path + initialization_script (query strings inside
    // WebviewUrl::App fail Tauri's production asset lookup and render a blank window!).
    let url = WebviewUrl::App(PathBuf::from("index.html"));
    let bg_color = if is_dark {
        tauri::window::Color(17, 18, 20, 255)
    } else {
        tauri::window::Color(255, 255, 255, 255)
    };
    let win = WebviewWindowBuilder::new(app, label, url)
        .title(format!("{file_name} — Photos"))
        .inner_size(1120.0, 740.0)
        .min_inner_size(480.0, 360.0)
        .decorations(false)
        .transparent(false)
        .visible(false)
        .background_color(bg_color)
        .resizable(true)
        .shadow(true)
        .center()
        .initialization_script(&init_script)
        .build()
        .map_err(|e| format!("Failed to open standalone viewer window: {e}"))?;

    crate::services::window_chrome::apply_window_chrome(&win, is_dark);

    // Safety fallback so pop-out always reveals and comes to foreground even if WebView2
    // throttles requestAnimationFrame while hidden.
    let win_fallback = win.clone();
    std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_millis(550));
        if !win_fallback.is_visible().unwrap_or(true) {
            let _ = win_fallback.unminimize();
            let _ = win_fallback.show();
            let _ = win_fallback.set_focus();
        }
    });
    Ok(())
}

#[tauri::command]
pub async fn open_popout_window(
    app: AppHandle,
    path: String,
    dark: Option<bool>,
) -> Result<(), String> {
    let validated = crate::filesystem::validate_existing_file(&path)?;
    spawn_viewer_window(&app, &validated, dark.unwrap_or(false))
}
