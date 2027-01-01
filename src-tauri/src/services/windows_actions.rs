use crate::image_engine::decoder::{apply_exif_orientation, DecoderRegistry};
use crate::image_engine::formats::detect_format;
use crate::metadata::extract_exif;
use std::borrow::Cow;
use std::path::{Path, PathBuf};

/// Copy decoded image pixel data (RGBA8) directly to the OS clipboard.
pub fn copy_image_to_clipboard(path: &Path) -> Result<(), String> {
    let detected = detect_format(path).map_err(|err| format!("Format detection failed: {err}"))?;
    let orientation = extract_exif(path).and_then(|e| e.orientation);
    let registry = DecoderRegistry::default();
    let img = registry
        .decode(path, &detected, Some(4096))
        .map_err(|err| err.to_string())?;
    let rgba = apply_exif_orientation(img, orientation).to_rgba8();
    let (width, height) = rgba.dimensions();

    let mut clipboard =
        arboard::Clipboard::new().map_err(|err| format!("Could not open clipboard: {err}"))?;
    let image_data = arboard::ImageData {
        width: width as usize,
        height: height as usize,
        bytes: Cow::Owned(rgba.into_raw()),
    };
    clipboard
        .set_image(image_data)
        .map_err(|err| format!("Failed to copy image to clipboard: {err}"))?;
    Ok(())
}

/// Set the given image as the Windows desktop wallpaper (converting exotic formats to a clean
/// BMP/PNG inside `cache_dir` so Windows accepts WebP, SVG, JXL, HEIC, AVIF, and RAW seamlessly!).
#[cfg(target_os = "windows")]
pub fn set_desktop_wallpaper(path: &Path, cache_dir: &Path) -> Result<(), String> {
    use std::os::windows::ffi::OsStrExt;
    use windows::Win32::UI::WindowsAndMessaging::{
        SystemParametersInfoW, SPIF_SENDCHANGE, SPIF_UPDATEINIFILE, SPI_SETDESKWALLPAPER,
    };

    let wallpaper_path = prepare_windows_compatible_image(path, cache_dir, "current_wallpaper.bmp")?;
    let wide: Vec<u16> = wallpaper_path
        .as_os_str()
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();

    unsafe {
        SystemParametersInfoW(
            SPI_SETDESKWALLPAPER,
            0,
            Some(wide.as_ptr() as *mut std::ffi::c_void),
            SPIF_UPDATEINIFILE | SPIF_SENDCHANGE,
        )
        .map_err(|err| format!("Failed to set desktop wallpaper: {err}"))?;
    }
    Ok(())
}

#[cfg(not(target_os = "windows"))]
pub fn set_desktop_wallpaper(_path: &Path, _cache_dir: &Path) -> Result<(), String> {
    Err("Set as wallpaper is currently only implemented on Windows.".to_string())
}

/// Open the native Windows Print Pictures dialog for the given image (converting non-native formats
/// like WebP/SVG/JXL/HEIC/RAW to a temporary PNG first so printing always succeeds).
#[cfg(target_os = "windows")]
pub fn print_image_native(path: &Path, cache_dir: &Path) -> Result<(), String> {
    use std::os::windows::ffi::OsStrExt;
    use windows::core::PCWSTR;
    use windows::Win32::UI::Shell::ShellExecuteW;
    use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    let print_target: PathBuf = if matches!(ext.as_str(), "jpg" | "jpeg" | "png" | "bmp" | "tif" | "tiff" | "gif") {
        path.to_path_buf()
    } else {
        prepare_windows_compatible_image(path, cache_dir, "print_temp.png")?
    };

    let verb: Vec<u16> = "print\0".encode_utf16().collect();
    let file_wide: Vec<u16> = print_target
        .as_os_str()
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();

    let result = unsafe {
        ShellExecuteW(
            None,
            PCWSTR(verb.as_ptr()),
            PCWSTR(file_wide.as_ptr()),
            None,
            None,
            SW_SHOWNORMAL,
        )
    };

    if (result.0 as isize) <= 32 {
        return Err("Could not launch Windows print dialog for this image.".to_string());
    }
    Ok(())
}

/// Open the given file in an external editor: "paint" launches mspaint.exe; "choose" opens Windows' Open With dialog.
#[cfg(target_os = "windows")]
pub fn open_in_external_editor(path: &Path, editor: &str) -> Result<(), String> {
    use std::process::Command;
    let target = path.to_string_lossy().into_owned();
    match editor {
        "paint" => {
            Command::new("mspaint.exe")
                .arg(&target)
                .spawn()
                .map_err(|e| format!("Failed to launch Paint: {e}"))?;
            Ok(())
        }
        _ => {
            // Native Windows "Open with" app chooser dialog
            Command::new("rundll32.exe")
                .args(["shell32.dll,OpenAs_RunDLL", &target])
                .spawn()
                .map_err(|e| format!("Failed to open app chooser: {e}"))?;
            Ok(())
        }
    }
}

#[cfg(not(target_os = "windows"))]
pub fn open_in_external_editor(_path: &Path, _editor: &str) -> Result<(), String> {
    Err("External editor launch is currently only implemented on Windows.".to_string())
}

#[cfg(not(target_os = "windows"))]
pub fn print_image_native(_path: &Path, _cache_dir: &Path) -> Result<(), String> {
    Err("Native printing is currently only implemented on Windows.".to_string())
}

#[cfg(target_os = "windows")]
fn prepare_windows_compatible_image(
    source: &Path,
    cache_dir: &Path,
    target_filename: &str,
) -> Result<PathBuf, String> {
    std::fs::create_dir_all(cache_dir)
        .map_err(|err| format!("Failed to create cache dir: {err}"))?;
    let dest = cache_dir.join(target_filename);

    let detected = detect_format(source).map_err(|err| format!("Format detection failed: {err}"))?;
    let orientation = extract_exif(source).and_then(|e| e.orientation);
    let registry = DecoderRegistry::default();
    let img = registry
        .decode(source, &detected, None)
        .map_err(|err| err.to_string())?;
    let oriented = apply_exif_orientation(img, orientation);
    oriented
        .save(&dest)
        .map_err(|err| format!("Failed to save converted image: {err}"))?;
    Ok(dest)
}
