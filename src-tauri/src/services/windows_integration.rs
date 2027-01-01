use serde::Serialize;

pub const SUPPORTED_EXTENSIONS: &[&str] = &[
    "jpg", "jpeg", "jpe", "png", "apng", "webp", "gif", "bmp", "dib", "tif", "tiff", "qoi", "ico",
    "cur", "tga", "targa", "dds", "hdr", "exr", "pnm", "pbm", "pgm", "ppm", "svg", "jxl", "avif",
    "heic", "heif", "hif", "cr2", "cr3", "nef", "nrw", "arw", "dng", "raf", "orf", "rw2", "pef",
];

pub const VIDEO_EXTENSIONS: &[&str] = &["mp4", "m4v", "mov", "webm", "mkv", "avi"];

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WindowsIntegrationStatus {
    pub supported: bool,
    pub registered: bool,
    pub executable_path: String,
}

#[cfg(target_os = "windows")]
pub fn get_status() -> WindowsIntegrationStatus {
    use winreg::enums::HKEY_CURRENT_USER;
    use winreg::RegKey;

    let exe = std::env::current_exe()
        .map(|p| p.to_string_lossy().into_owned())
        .unwrap_or_default();

    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    let registered = hkcu
        .open_subkey("Software\\Classes\\SystemFileAssociations\\image\\shell\\OpenInPhotos")
        .is_ok()
        && hkcu
            .open_subkey("Software\\Photos\\Capabilities\\FileAssociations")
            .is_ok();

    WindowsIntegrationStatus {
        supported: true,
        registered,
        executable_path: exe,
    }
}

#[cfg(not(target_os = "windows"))]
pub fn get_status() -> WindowsIntegrationStatus {
    WindowsIntegrationStatus {
        supported: false,
        registered: false,
        executable_path: String::new(),
    }
}

/// Register "Open in Photos" right-click menu, "Open with -> Photos", and Windows Default Apps
/// capabilities under HKEY_CURRENT_USER (no administrator privileges required).
#[cfg(target_os = "windows")]
pub fn register_current_user() -> Result<(), String> {
    use winreg::enums::HKEY_CURRENT_USER;
    use winreg::RegKey;

    let exe = std::env::current_exe()
        .map_err(|err| format!("Could not determine executable path: {err}"))?;
    let exe_str = exe.to_string_lossy().into_owned();
    let command_str = format!("\"{exe_str}\" \"%1\"");
    let assets_dir = exe.parent().map(|d| d.join("assets"));
    let app_icon_str = assets_dir
        .as_ref()
        .map(|d| d.join("icon.ico"))
        .filter(|p| p.exists())
        .map(|p| format!("{},0", p.to_string_lossy()))
        .unwrap_or_else(|| format!("{exe_str},0"));
    // Use clean generic photo/video document icons on associated files in Explorer
    // instead of stamping the app logo onto every image/video.
    let image_file_icon_str = assets_dir
        .as_ref()
        .map(|d| d.join("file-image.ico"))
        .filter(|p| p.exists())
        .map(|p| format!("{},0", p.to_string_lossy()))
        .unwrap_or_else(|| "%SystemRoot%\\System32\\imageres.dll,-72".to_string());
    let video_file_icon_str = assets_dir
        .as_ref()
        .map(|d| d.join("file-video.ico"))
        .filter(|p| p.exists())
        .map(|p| format!("{},0", p.to_string_lossy()))
        .unwrap_or_else(|| "%SystemRoot%\\System32\\imageres.dll,-18".to_string());
    let prog_id = "Photos.Image";
    let video_prog_id = "Photos.Video";

    let hkcu = RegKey::predef(HKEY_CURRENT_USER);

    // 1. ProgID describing how Photos opens image files (clean photo document icon)
    let (prog_key, _) = hkcu
        .create_subkey(format!("Software\\Classes\\{prog_id}"))
        .map_err(|err| format!("Registry write failed (ProgID): {err}"))?;
    prog_key
        .set_value("", &"Photos Image")
        .map_err(|err| format!("Registry write failed: {err}"))?;
    let (prog_icon, _) = prog_key
        .create_subkey("DefaultIcon")
        .map_err(|err| format!("Registry write failed (DefaultIcon): {err}"))?;
    prog_icon
        .set_value("", &image_file_icon_str)
        .map_err(|err| format!("Registry write failed: {err}"))?;
    let (prog_cmd, _) = prog_key
        .create_subkey("shell\\open\\command")
        .map_err(|err| format!("Registry write failed (open command): {err}"))?;
    prog_cmd
        .set_value("", &command_str)
        .map_err(|err| format!("Registry write failed: {err}"))?;

    // 1b. ProgID for video files (clean video document icon)
    let (vprog_key, _) = hkcu
        .create_subkey(format!("Software\\Classes\\{video_prog_id}"))
        .map_err(|err| format!("Registry write failed (Video ProgID): {err}"))?;
    vprog_key
        .set_value("", &"Photos Video")
        .map_err(|err| format!("Registry write failed: {err}"))?;
    let (vprog_icon, _) = vprog_key
        .create_subkey("DefaultIcon")
        .map_err(|err| format!("Registry write failed (Video DefaultIcon): {err}"))?;
    vprog_icon
        .set_value("", &video_file_icon_str)
        .map_err(|err| format!("Registry write failed: {err}"))?;
    let (vprog_cmd, _) = vprog_key
        .create_subkey("shell\\open\\command")
        .map_err(|err| format!("Registry write failed (Video open command): {err}"))?;
    vprog_cmd
        .set_value("", &command_str)
        .map_err(|err| format!("Registry write failed: {err}"))?;

    // 2. Explorer right-click menu: "Open in Photos" on image files (keeps app icon)
    let (ctx_key, _) = hkcu
        .create_subkey("Software\\Classes\\SystemFileAssociations\\image\\shell\\OpenInPhotos")
        .map_err(|err| format!("Registry write failed (context menu): {err}"))?;
    ctx_key
        .set_value("", &"Open in Photos")
        .map_err(|err| format!("Registry write failed: {err}"))?;
    ctx_key
        .set_value("Icon", &app_icon_str)
        .map_err(|err| format!("Registry write failed: {err}"))?;
    let (ctx_cmd, _) = ctx_key
        .create_subkey("command")
        .map_err(|err| format!("Registry write failed (context menu command): {err}"))?;
    ctx_cmd
        .set_value("", &command_str)
        .map_err(|err| format!("Registry write failed: {err}"))?;

    // 3. Applications entry for "Open with -> Photos" (clean photo icon for associated files)
    let exe_name = exe
        .file_name()
        .map(|s| s.to_string_lossy().into_owned())
        .unwrap_or_else(|| "photos.exe".to_string());
    let (app_key, _) = hkcu
        .create_subkey(format!("Software\\Classes\\Applications\\{exe_name}"))
        .map_err(|err| format!("Registry write failed (Applications): {err}"))?;
    app_key
        .set_value("FriendlyAppName", &"Photos")
        .map_err(|err| format!("Registry write failed: {err}"))?;
    let (app_icon, _) = app_key
        .create_subkey("DefaultIcon")
        .map_err(|err| format!("Registry write failed: {err}"))?;
    app_icon
        .set_value("", &image_file_icon_str)
        .map_err(|err| format!("Registry write failed: {err}"))?;
    let (app_cmd, _) = app_key
        .create_subkey("shell\\open\\command")
        .map_err(|err| format!("Registry write failed: {err}"))?;
    app_cmd
        .set_value("", &command_str)
        .map_err(|err| format!("Registry write failed: {err}"))?;
    let (supported_types, _) = app_key
        .create_subkey("SupportedTypes")
        .map_err(|err| format!("Registry write failed: {err}"))?;

    // 4. Default Apps registration (Software\Photos\Capabilities + RegisteredApplications)
    let (cap_key, _) = hkcu
        .create_subkey("Software\\Photos\\Capabilities")
        .map_err(|err| format!("Registry write failed (Capabilities): {err}"))?;
    cap_key
        .set_value("ApplicationName", &"Photos")
        .map_err(|err| format!("Registry write failed: {err}"))?;
    cap_key
        .set_value(
            "ApplicationDescription",
            &"Fast, minimal desktop photo viewer and image library manager",
        )
        .map_err(|err| format!("Registry write failed: {err}"))?;
    let (assoc_key, _) = cap_key
        .create_subkey("FileAssociations")
        .map_err(|err| format!("Registry write failed (FileAssociations): {err}"))?;

    for ext in SUPPORTED_EXTENSIONS {
        let dot_ext = format!(".{ext}");
        let _ = supported_types.set_value(&dot_ext, &"");
        let _ = assoc_key.set_value(&dot_ext, &prog_id);
        if let Ok((open_with, _)) = hkcu.create_subkey(format!("Software\\Classes\\{dot_ext}\\OpenWithProgids")) {
            let _ = open_with.set_value(prog_id, &"");
        }
    }

    for ext in VIDEO_EXTENSIONS {
        let dot_ext = format!(".{ext}");
        let _ = supported_types.set_value(&dot_ext, &"");
        let _ = assoc_key.set_value(&dot_ext, &video_prog_id);
        if let Ok((open_with, _)) = hkcu.create_subkey(format!("Software\\Classes\\{dot_ext}\\OpenWithProgids")) {
            let _ = open_with.set_value(video_prog_id, &"");
        }
    }

    let (reg_apps, _) = hkcu
        .create_subkey("Software\\RegisteredApplications")
        .map_err(|err| format!("Registry write failed (RegisteredApplications): {err}"))?;
    reg_apps
        .set_value("Photos", &"Software\\Photos\\Capabilities")
        .map_err(|err| format!("Registry write failed: {err}"))?;

    unsafe {
        use windows::Win32::UI::Shell::{SHChangeNotify, SHCNE_ASSOCCHANGED, SHCNF_IDLIST};
        SHChangeNotify(SHCNE_ASSOCCHANGED, SHCNF_IDLIST, None, None);
    }

    Ok(())
}

#[cfg(not(target_os = "windows"))]
pub fn register_current_user() -> Result<(), String> {
    Err("Windows integration is only available on Windows.".to_string())
}

#[cfg(target_os = "windows")]
pub fn unregister_current_user() -> Result<(), String> {
    use winreg::enums::HKEY_CURRENT_USER;
    use winreg::RegKey;

    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    let _ = hkcu.delete_subkey_all("Software\\Classes\\SystemFileAssociations\\image\\shell\\OpenInPhotos");
    let _ = hkcu.delete_subkey_all("Software\\Classes\\Photos.Image");
    let _ = hkcu.delete_subkey_all("Software\\Classes\\Photos.Video");
    let _ = hkcu.delete_subkey_all("Software\\Photos");

    if let Ok(exe) = std::env::current_exe() {
        if let Some(name) = exe.file_name().map(|s| s.to_string_lossy().into_owned()) {
            let _ = hkcu.delete_subkey_all(format!("Software\\Classes\\Applications\\{name}"));
        }
    }
    if let Ok(reg_apps) = hkcu.open_subkey_with_flags(
        "Software\\RegisteredApplications",
        winreg::enums::KEY_SET_VALUE,
    ) {
        let _ = reg_apps.delete_value("Photos");
    }

    for ext in SUPPORTED_EXTENSIONS {
        if let Ok(ow) = hkcu.open_subkey_with_flags(
            format!("Software\\Classes\\.{ext}\\OpenWithProgids"),
            winreg::enums::KEY_SET_VALUE,
        ) {
            let _ = ow.delete_value("Photos.Image");
        }
    }
    for ext in VIDEO_EXTENSIONS {
        if let Ok(ow) = hkcu.open_subkey_with_flags(
            format!("Software\\Classes\\.{ext}\\OpenWithProgids"),
            winreg::enums::KEY_SET_VALUE,
        ) {
            let _ = ow.delete_value("Photos.Video");
        }
    }

    unsafe {
        use windows::Win32::UI::Shell::{SHChangeNotify, SHCNE_ASSOCCHANGED, SHCNF_IDLIST};
        SHChangeNotify(SHCNE_ASSOCCHANGED, SHCNF_IDLIST, None, None);
    }

    Ok(())
}

#[cfg(not(target_os = "windows"))]
pub fn unregister_current_user() -> Result<(), String> {
    Ok(())
}

#[cfg(target_os = "windows")]
pub fn open_default_apps_settings() -> Result<(), String> {
    std::process::Command::new("explorer.exe")
        .arg("ms-settings:defaultapps")
        .spawn()
        .map_err(|err| format!("Failed to open Windows Default Apps settings: {err}"))?;
    Ok(())
}

#[cfg(not(target_os = "windows"))]
pub fn open_default_apps_settings() -> Result<(), String> {
    Err("Default Apps settings shortcut is only available on Windows.".to_string())
}
