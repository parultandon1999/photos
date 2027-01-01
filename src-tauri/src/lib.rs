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
    use tauri::Emitter;
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, argv, cwd| {
            // Resolve image arg relative to caller's cwd (Explorer/Open With).
            let cwd_path = std::path::PathBuf::from(&cwd);
            if let Some(path) = commands::library_commands::extract_image_arg_with_cwd(
                argv.into_iter().skip(1),
                if cwd.is_empty() { None } else { Some(cwd_path.as_path()) },
            ) {
                let app_handle = app.clone();
                // NEVER call WebviewWindowBuilder::build() synchronously inside the
                // single-instance callback on Windows (WndProc re-entrancy can deadlock
                // or silently drop WebView2 window creation!). Always spawn on a worker thread
                // with a visible fallback to the main window if spawning ever fails.
                std::thread::spawn(move || {
                    let is_dark = settings::settings_file_path(&app_handle)
                        .map(|p| matches!(settings::load_from_path(&p).theme, settings::ThemeMode::Dark))
                        .unwrap_or(false);
                    if let Err(err) = commands::system_commands::spawn_viewer_window(
                        &app_handle,
                        std::path::Path::new(&path),
                        is_dark,
                    ) {
                        commands::system_commands::log_launch_error(
                            &app_handle,
                            &format!("spawn_viewer_window failed for '{path}': {err}"),
                        );
                        if let Some(window) = app_handle.get_webview_window("main") {
                            let _ = window.unminimize();
                            let _ = window.show();
                            let _ = window.set_focus();
                        }
                        let _ = app_handle.emit("app:open-file", path);
                    }
                });
                return;
            }
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.show();
                let _ = window.set_focus();
                let _ = app.emit("app:open-gallery", ());
            } else if let Some((_label, window)) = app.webview_windows().into_iter().next() {
                let _ = window.unminimize();
                let _ = window.show();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let state = commands::library_commands::init_app_state(app.handle())
                .map_err(|err| Box::new(std::io::Error::other(err)))?;
            app.manage(state);
            if let Some(window) = app.get_webview_window("main") {
                let is_dark = settings::settings_file_path(app.handle())
                    .map(|p| matches!(settings::load_from_path(&p).theme, settings::ThemeMode::Dark))
                    .unwrap_or(false);
                services::window_chrome::apply_window_chrome(&window, is_dark);
                // Safety fallback: ensure main window always shows & focuses even if WebView2
                // is slow or throttles requestAnimationFrame while hidden.
                let win_fallback = window.clone();
                std::thread::spawn(move || {
                    std::thread::sleep(std::time::Duration::from_millis(650));
                    if !win_fallback.is_visible().unwrap_or(true) {
                        let _ = win_fallback.unminimize();
                        let _ = win_fallback.show();
                        let _ = win_fallback.set_focus();
                    }
                });
            }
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
            commands::library_commands::auto_index_image_folder,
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
            commands::org_commands::rename_file_by_path,
            commands::org_commands::trash_file_by_path,
            commands::advanced_commands::load_edit_recipe,
            commands::advanced_commands::save_edit_recipe,
            commands::advanced_commands::reset_edit_recipe,
            commands::advanced_commands::export_edited_image,
            commands::advanced_commands::find_duplicates,
            commands::system_commands::take_startup_file,
            commands::system_commands::get_windows_integration_status,
            commands::system_commands::register_windows_integration,
            commands::system_commands::unregister_windows_integration,
            commands::system_commands::open_windows_default_apps,
            commands::system_commands::copy_image_to_clipboard,
            commands::system_commands::set_as_wallpaper,
            commands::system_commands::print_image,
            commands::system_commands::open_in_external_editor,
            commands::system_commands::save_binary_file,
            commands::system_commands::detect_motion_photo,
            commands::system_commands::read_motion_photo_video,
            commands::system_commands::open_popout_window,
            commands::extra_commands::read_raw_media_bytes,
            commands::extra_commands::extract_ocr_text,
            commands::extra_commands::get_people_counts,
            commands::extra_commands::scan_faces_in_library,
            commands::extra_commands::batch_set_favorite,
            commands::extra_commands::batch_trash_files,
            commands::extra_commands::batch_export_copies,
            commands::pro_editor_commands::auto_enhance_image,
            commands::pro_editor_commands::apply_background_remove,
            commands::pro_editor_commands::get_bg_model_status,
            commands::pro_editor_commands::download_bg_model,
            commands::pro_editor_commands::delete_bg_model,
            commands::pro_editor_commands::import_bg_model,
            commands::pro_editor_commands::apply_brush_erase,
            commands::pro_editor_commands::get_lama_model_status,
            commands::pro_editor_commands::download_lama_onnx_model,
            commands::pro_editor_commands::delete_lama_onnx_model,
            commands::pro_editor_commands::import_lama_onnx_model,
            commands::pro_editor_commands::has_lama_onnx_model,
            commands::pro_editor_commands::apply_brush_blur,
            commands::pro_editor_commands::has_optional_onnx_model,
            services::window_chrome::set_window_theme,
            services::window_chrome::set_window_mica,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Photos application");
}

#[cfg(test)]
mod integration_tests {
    use crate::database::models::{LibraryQuery, UpsertMediaRecord};
    use crate::database::Database;
    use crate::image_engine::editor::{export_edited_image, EditRecipe};
    use crate::image_engine::formats::{detect_format, FormatId};
    use crate::metadata::inspect_image;
    use crate::services::duplicates::find_exact_duplicates;
    use crate::thumbnails::{compute_thumb_key, get_or_generate_thumbnail};
    use image::{ImageBuffer, Rgb};
    use std::fs;

    #[test]
    fn full_desktop_workflow_end_to_end() {
        let root = std::env::temp_dir().join("photos_e2e_workflow_test");
        let _ = fs::remove_dir_all(&root);
        let cache_dir = root.join("thumbs");
        fs::create_dir_all(&cache_dir).expect("create temp dirs");

        let img_a = root.join("alpha.png");
        let img_b_dup = root.join("alpha_copy.png");
        let exported = root.join("alpha_edited.jpg");

        let synthetic = ImageBuffer::from_fn(120, 80, |x, y| {
            Rgb([(x * 2) as u8, (y * 3) as u8, 140u8])
        });
        synthetic.save(&img_a).expect("save alpha.png");
        fs::copy(&img_a, &img_b_dup).expect("copy duplicate");

        // 1. Magic-byte detection & inspection
        let detected = detect_format(&img_a).expect("detect format");
        assert_eq!(detected.descriptor.id, FormatId::Png);
        let inspection = inspect_image(&img_a).expect("inspect");
        assert_eq!(inspection.image.as_ref().unwrap().width, 120);

        // 2. Thumbnail generation & disk cache hit
        let tkey = compute_thumb_key(&inspection.file.full_path, inspection.file.size_bytes as i64, None);
        let (bytes1, _) = get_or_generate_thumbnail(&cache_dir, &img_a, &tkey, None, true).expect("thumb gen");
        let (bytes2, _) = get_or_generate_thumbnail(&cache_dir, &img_a, &tkey, None, true).expect("thumb cache");
        assert_eq!(bytes1, bytes2);

        // 3. SQLite index, favorites, albums, and edit recipe persistence
        let db = Database::open_in_memory().expect("db");
        let folder = db.add_or_get_folder(&root.to_string_lossy(), "Test").expect("folder");
        let make_rec = |p: &std::path::Path, name: &str| UpsertMediaRecord {
            folder_id: folder.id,
            path: p.to_string_lossy().into_owned(),
            file_name: name.to_string(),
            extension: "png".to_string(),
            format_id: "png".to_string(),
            format_label: "PNG".to_string(),
            mime_type: "image/png".to_string(),
            support_status: "supported".to_string(),
            size_bytes: fs::metadata(p).unwrap().len() as i64,
            width: Some(120),
            height: Some(80),
            orientation: Some(1),
            aspect_ratio: Some(1.5),
            date_taken: None,
            modified_at: None,
            created_at: None,
            camera_make: None,
            camera_model: None,
            lens_model: None,
            iso: None,
            aperture: None,
            shutter_speed: None,
            focal_length: None,
            gps_lat: None,
            gps_lon: None,
            color_space: Some("RGB".to_string()),
            bit_depth: Some(8),
            has_alpha: false,
            thumb_key: tkey.clone(),
        };
        db.upsert_media_batch(&[make_rec(&img_a, "alpha.png"), make_rec(&img_b_dup, "alpha_copy.png")])
            .expect("upsert");

        let all = db.query_items(&LibraryQuery::default()).expect("query");
        assert_eq!(all.total, 2);

        db.set_favorite(all.items[0].id, true).expect("favorite");
        let album = db.create_album("Selects").expect("album");
        db.add_items_to_album(album.id, &[all.items[0].id]).expect("add to album");

        // 4. Non-destructive recipe persistence & real JPEG export
        let recipe = EditRecipe {
            contrast: 15.0,
            saturation: 20.0,
            crop_w: 0.75,
            ..Default::default()
        };
        let recipe_json = serde_json::to_string(&recipe).unwrap();
        db.save_edit_recipe_json(all.items[0].id, &recipe_json).expect("save recipe");
        assert!(db.load_edit_recipe_json(all.items[0].id).expect("load recipe").is_some());

        export_edited_image(&img_a, &exported, None, &recipe, "jpeg", 90).expect("export");
        assert!(exported.exists());
        assert_eq!(detect_format(&exported).unwrap().descriptor.id, FormatId::Jpeg);

        // 5. Exact duplicate detection via SHA-256
        let dupes = find_exact_duplicates(&all.items);
        assert_eq!(dupes.len(), 1);
        assert_eq!(dupes[0].items.len(), 2);

        let _ = fs::remove_dir_all(&root);
    }
}
