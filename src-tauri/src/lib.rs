pub mod commands;
pub mod database;
pub mod filesystem;
pub mod image_engine;
pub mod metadata;
pub mod search;
pub mod services;
pub mod settings;
pub mod thumbnails;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            commands::get_app_info,
            commands::load_settings,
            commands::save_settings,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Photos application");
}
