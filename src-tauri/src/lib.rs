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
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            commands::get_app_info,
            commands::load_settings,
            commands::save_settings,
            commands::image_commands::get_supported_formats,
            commands::image_commands::inspect_image,
            commands::image_commands::decode_image,
            commands::image_commands::get_image_histogram,
            commands::image_commands::list_sibling_images,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Photos application");
}
