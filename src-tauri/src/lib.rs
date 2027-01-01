pub mod commands;
pub mod database;
pub mod filesystem;
pub mod image_engine;
pub mod metadata;
pub mod search;
pub mod services;
pub mod settings;
pub mod thumbnails;

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let state = commands::library_commands::init_app_state(app.handle())
                .map_err(|err| Box::new(std::io::Error::other(err)))?;
            app.manage(state);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_app_info,
            commands::load_settings,
            commands::save_settings,
            commands::image_commands::get_supported_formats,
            commands::image_commands::inspect_image,
            commands::image_commands::decode_image,
            commands::image_commands::get_image_histogram,
            commands::image_commands::list_sibling_images,
            commands::library_commands::add_library_folder,
            commands::library_commands::list_library_folders,
            commands::library_commands::remove_library_folder,
            commands::library_commands::rescan_folder,
            commands::library_commands::rescan_all_folders,
            commands::library_commands::cancel_library_scan,
            commands::library_commands::query_library_items,
            commands::library_commands::get_library_stats,
            commands::library_commands::get_thumbnail,
            commands::library_commands::clear_thumbnail_cache,
            commands::org_commands::set_favorite,
            commands::org_commands::toggle_favorite_by_path,
            commands::org_commands::create_album,
            commands::org_commands::rename_album,
            commands::org_commands::delete_album,
            commands::org_commands::list_albums,
            commands::org_commands::add_items_to_album,
            commands::org_commands::remove_items_from_album,
            commands::org_commands::get_smart_collection_counts,
            commands::org_commands::reveal_file,
            commands::org_commands::rename_media_file,
            commands::org_commands::trash_media_file,
            commands::advanced_commands::load_edit_recipe,
            commands::advanced_commands::save_edit_recipe,
            commands::advanced_commands::reset_edit_recipe,
            commands::advanced_commands::export_edited_image,
            commands::advanced_commands::find_duplicates,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Photos application");
}
