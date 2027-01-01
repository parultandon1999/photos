use crate::image_engine::decoder::DecodeError;
use image::DynamicImage;
use std::path::Path;

/// Decode images using Windows Imaging Component (WIC), which supports installed OS/Store codecs
/// including HEIC/HEIF, AVIF, Camera RAW (DNG/CR2/CR3/NEF/ARW/RAF/ORF/RW2/PEF), CUR, and JPEG XR.
#[cfg(target_os = "windows")]
pub fn decode_with_wic(path: &Path) -> Result<DynamicImage, DecodeError> {
    use image::RgbaImage;
    use std::os::windows::ffi::OsStrExt;
    use windows::core::PCWSTR;
    use windows::Win32::Graphics::Imaging::{
        CLSID_WICImagingFactory, GUID_WICPixelFormat32bppRGBA, IWICImagingFactory,
        WICBitmapDitherTypeNone, WICBitmapPaletteTypeMedianCut, WICDecodeMetadataCacheOnDemand,
    };
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CLSCTX_INPROC_SERVER, COINIT_MULTITHREADED,
    };

    let wide_path: Vec<u16> = path
        .as_os_str()
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();

    unsafe {
        // Initialize COM on worker thread (RPC_E_CHANGED_MODE is fine if already initialized)
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);

        let factory: IWICImagingFactory =
            CoCreateInstance(&CLSID_WICImagingFactory, None, CLSCTX_INPROC_SERVER).map_err(|e| {
                DecodeError::UnsupportedFormat {
                    label: "Windows Codec".to_string(),
                    reason: format!("Could not initialize Windows Imaging Component: {e}"),
                }
            })?;

        let decoder = factory
            .CreateDecoderFromFilename(
                PCWSTR(wide_path.as_ptr()),
                None,
                windows::Win32::Foundation::GENERIC_READ,
                WICDecodeMetadataCacheOnDemand,
            )
            .map_err(|e| DecodeError::UnsupportedFormat {
                label: "Windows Codec".to_string(),
                reason: format!(
                    "No Windows codec installed for this file (install HEIF / AV1 / Raw Image Extension from Microsoft Store): {e}"
                ),
            })?;

        let frame = decoder
            .GetFrame(0)
            .map_err(|e| DecodeError::CorruptData(format!("WIC GetFrame failed: {e}")))?;

        let mut width = 0u32;
        let mut height = 0u32;
        frame
            .GetSize(&mut width, &mut height)
            .map_err(|e| DecodeError::CorruptData(format!("WIC GetSize failed: {e}")))?;

        if width == 0 || height == 0 || width > 24_000 || height > 24_000 {
            return Err(DecodeError::ImageTooLarge(format!("WIC {width}x{height}")));
        }

        let converter = factory
            .CreateFormatConverter()
            .map_err(|e| DecodeError::CorruptData(format!("WIC CreateFormatConverter failed: {e}")))?;

        converter
            .Initialize(
                &frame,
                &GUID_WICPixelFormat32bppRGBA,
                WICBitmapDitherTypeNone,
                None,
                0.0,
                WICBitmapPaletteTypeMedianCut,
            )
            .map_err(|e| DecodeError::CorruptData(format!("WIC pixel conversion failed: {e}")))?;

        let stride = width * 4;
        let buf_len = (stride as usize) * (height as usize);
        let mut buffer = vec![0u8; buf_len];
        converter
            .CopyPixels(std::ptr::null(), stride, &mut buffer)
            .map_err(|e| DecodeError::CorruptData(format!("WIC CopyPixels failed: {e}")))?;

        let img = RgbaImage::from_raw(width, height, buffer)
            .ok_or_else(|| DecodeError::CorruptData("WIC buffer size mismatch".to_string()))?;
        Ok(DynamicImage::ImageRgba8(img))
    }
}

#[cfg(target_os = "windows")]
pub fn probe_wic_dimensions(path: &Path) -> Option<(u32, u32)> {
    use std::os::windows::ffi::OsStrExt;
    use windows::core::PCWSTR;
    use windows::Win32::Graphics::Imaging::{
        CLSID_WICImagingFactory, IWICImagingFactory, WICDecodeMetadataCacheOnDemand,
    };
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CLSCTX_INPROC_SERVER, COINIT_MULTITHREADED,
    };

    let wide_path: Vec<u16> = path
        .as_os_str()
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();

    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let factory: IWICImagingFactory =
            CoCreateInstance(&CLSID_WICImagingFactory, None, CLSCTX_INPROC_SERVER).ok()?;
        let decoder = factory
            .CreateDecoderFromFilename(
                PCWSTR(wide_path.as_ptr()),
                None,
                windows::Win32::Foundation::GENERIC_READ,
                WICDecodeMetadataCacheOnDemand,
            )
            .ok()?;
        let frame = decoder.GetFrame(0).ok()?;
        let mut w = 0u32;
        let mut h = 0u32;
        frame.GetSize(&mut w, &mut h).ok()?;
        if w > 0 && h > 0 {
            Some((w, h))
        } else {
            None
        }
    }
}

#[cfg(not(target_os = "windows"))]
pub fn decode_with_wic(_path: &Path) -> Result<DynamicImage, DecodeError> {
    Err(DecodeError::UnsupportedFormat {
        label: "Windows Codec".to_string(),
        reason: "WIC fallback is only available on Windows".to_string(),
    })
}

#[cfg(not(target_os = "windows"))]
pub fn probe_wic_dimensions(_path: &Path) -> Option<(u32, u32)> {
    None
}
