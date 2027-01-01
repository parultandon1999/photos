use crate::image_engine::decoder::DecodeError;
use image::DynamicImage;
use std::path::Path;

/// Extract a crisp thumbnail frame for video files (MP4, MOV, MKV, WebM, AVI) via Windows Shell
/// `IShellItemImageFactory` — zero external ffmpeg binary required!
#[cfg(target_os = "windows")]
pub fn extract_video_thumbnail(path: &Path, max_dim: i32) -> Result<DynamicImage, DecodeError> {
    use image::RgbaImage;
    use std::os::windows::ffi::OsStrExt;
    use windows::core::PCWSTR;
    use windows::Win32::Foundation::SIZE;
    use windows::Win32::Graphics::Gdi::{
        CreateCompatibleDC, DeleteDC, DeleteObject, GetDIBits, GetObjectW, BITMAP, BITMAPINFO,
        BITMAPINFOHEADER, BI_RGB, DIB_RGB_COLORS,
    };
    use windows::Win32::System::Com::{CoInitializeEx, COINIT_MULTITHREADED};
    use windows::Win32::UI::Shell::{
        IShellItemImageFactory, SHCreateItemFromParsingName, SIIGBF_BIGGERSIZEOK,
        SIIGBF_THUMBNAILONLY,
    };

    let wide: Vec<u16> = path
        .as_os_str()
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();

    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);

        let factory: IShellItemImageFactory =
            SHCreateItemFromParsingName(PCWSTR(wide.as_ptr()), None).map_err(|err| {
                DecodeError::UnsupportedFormat {
                    label: "Video Thumbnail".to_string(),
                    reason: format!("Shell item creation failed: {err}"),
                }
            })?;

        let hbmp = factory
            .GetImage(
                SIZE {
                    cx: max_dim,
                    cy: max_dim,
                },
                SIIGBF_THUMBNAILONLY | SIIGBF_BIGGERSIZEOK,
            )
            .map_err(|err| DecodeError::UnsupportedFormat {
                label: "Video Thumbnail".to_string(),
                reason: format!("Windows Shell could not extract frame: {err}"),
            })?;

        let mut bmp = BITMAP::default();
        let got = GetObjectW(
            hbmp.into(),
            std::mem::size_of::<BITMAP>() as i32,
            Some(&mut bmp as *mut _ as *mut std::ffi::c_void),
        );
        if got == 0 || bmp.bmWidth <= 0 || bmp.bmHeight <= 0 {
            let _ = DeleteObject(hbmp.into());
            return Err(DecodeError::CorruptData("Empty video thumbnail bitmap".to_string()));
        }

        let w = bmp.bmWidth as u32;
        let h = bmp.bmHeight as u32;
        let mut bmi = BITMAPINFO {
            bmiHeader: BITMAPINFOHEADER {
                biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
                biWidth: w as i32,
                biHeight: -(h as i32), // top-down
                biPlanes: 1,
                biBitCount: 32,
                biCompression: BI_RGB.0,
                ..Default::default()
            },
            ..Default::default()
        };

        let mut bgra = vec![0u8; (w * h * 4) as usize];
        let hdc = CreateCompatibleDC(None);
        let lines = GetDIBits(
            hdc,
            hbmp,
            0,
            h,
            Some(bgra.as_mut_ptr() as *mut std::ffi::c_void),
            &mut bmi,
            DIB_RGB_COLORS,
        );
        let _ = DeleteDC(hdc);
        let _ = DeleteObject(hbmp.into());

        if lines == 0 {
            return Err(DecodeError::CorruptData("GetDIBits failed for video thumbnail".to_string()));
        }

        // Convert BGRA -> RGBA
        for px in bgra.chunks_exact_mut(4) {
            px.swap(0, 2);
            px[3] = 255;
        }

        let img = RgbaImage::from_raw(w, h, bgra)
            .ok_or_else(|| DecodeError::CorruptData("Video thumbnail buffer mismatch".to_string()))?;
        Ok(DynamicImage::ImageRgba8(img))
    }
}

#[cfg(not(target_os = "windows"))]
pub fn extract_video_thumbnail(_path: &Path, _max_dim: i32) -> Result<DynamicImage, DecodeError> {
    Err(DecodeError::UnsupportedFormat {
        label: "Video Thumbnail".to_string(),
        reason: "Windows Shell thumbnail extraction is only available on Windows".to_string(),
    })
}
