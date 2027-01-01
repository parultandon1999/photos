//! Native Windows 11 DWM window chrome integration (rounded corners, theme sync, subtle border,
//! and optional real Windows 11 Mica backdrop translucency).

use tauri::WebviewWindow;

#[cfg(target_os = "windows")]
pub fn apply_window_chrome(window: &WebviewWindow, dark: bool) {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::Graphics::Dwm::{
        DwmSetWindowAttribute, DWMWA_BORDER_COLOR, DWMWA_USE_IMMERSIVE_DARK_MODE,
        DWMWA_WINDOW_CORNER_PREFERENCE, DWMWCP_ROUND,
    };

    let Ok(raw) = window.hwnd() else {
        return;
    };
    let hwnd = HWND(raw.0);

    unsafe {
        // Native Windows 11 rounded corners (graceful no-op on Windows 10)
        let corner = DWMWCP_ROUND.0 as u32;
        let _ = DwmSetWindowAttribute(
            hwnd,
            DWMWA_WINDOW_CORNER_PREFERENCE,
            &corner as *const _ as *const _,
            std::mem::size_of::<u32>() as u32,
        );

        // Sync dark mode frame attribute with the active app theme
        let dark_val: i32 = if dark { 1 } else { 0 };
        let _ = DwmSetWindowAttribute(
            hwnd,
            DWMWA_USE_IMMERSIVE_DARK_MODE,
            &dark_val as *const _ as *const _,
            std::mem::size_of::<i32>() as u32,
        );

        // Subtle neutral hairline border matching app tokens (COLORREF is 0x00BBGGRR)
        let border_color: u32 = if dark {
            0x0039_32_2E // #2E3239
        } else {
            0x00E2_DA_D5 // #D5DAE2
        };
        let _ = DwmSetWindowAttribute(
            hwnd,
            DWMWA_BORDER_COLOR,
            &border_color as *const _ as *const _,
            std::mem::size_of::<u32>() as u32,
        );
    }
}

#[cfg(target_os = "windows")]
pub fn apply_mica_backdrop(window: &WebviewWindow, enabled: bool) {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::Graphics::Dwm::{
        DwmSetWindowAttribute, DWMSBT_MAINWINDOW, DWMSBT_NONE, DWMWA_SYSTEMBACKDROP_TYPE,
    };

    let Ok(raw) = window.hwnd() else {
        return;
    };
    let hwnd = HWND(raw.0);
    let backdrop = if enabled {
        DWMSBT_MAINWINDOW.0 as i32
    } else {
        DWMSBT_NONE.0 as i32
    };
    unsafe {
        let _ = DwmSetWindowAttribute(
            hwnd,
            DWMWA_SYSTEMBACKDROP_TYPE,
            &backdrop as *const _ as *const _,
            std::mem::size_of::<i32>() as u32,
        );
    }
}

#[cfg(not(target_os = "windows"))]
pub fn apply_window_chrome(_window: &WebviewWindow, _dark: bool) {}

#[cfg(not(target_os = "windows"))]
pub fn apply_mica_backdrop(_window: &WebviewWindow, _enabled: bool) {}

#[tauri::command]
pub fn set_window_theme(window: WebviewWindow, dark: bool) {
    apply_window_chrome(&window, dark);
}

#[tauri::command]
pub fn set_window_mica(window: WebviewWindow, enabled: bool) {
    apply_mica_backdrop(&window, enabled);
}
