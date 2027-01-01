use crate::image_engine::decoder::DecodeError;
use image::{DynamicImage, RgbaImage};
use jxl_oxide::JxlImage;
use std::path::Path;

/// Pure-Rust JPEG XL (.jxl) decoder using `jxl-oxide`.
pub fn decode_jxl(path: &Path) -> Result<DynamicImage, DecodeError> {
    let image = JxlImage::builder()
        .open(path)
        .map_err(|err| DecodeError::CorruptData(format!("Failed to parse JXL: {err}")))?;

    let width = image.width();
    let height = image.height();
    if width == 0 || height == 0 || width > 24_000 || height > 24_000 {
        return Err(DecodeError::ImageTooLarge(format!("JXL {width}x{height}")));
    }

    let render = image
        .render_frame(0)
        .map_err(|err| DecodeError::CorruptData(format!("Failed to decode JXL frame: {err}")))?;
    let fb = render.image_all_channels();
    let channels = fb.channels();
    let buf = fb.buf();

    let mut rgba = Vec::with_capacity((width as usize) * (height as usize) * 4);
    for i in 0..((width as usize) * (height as usize)) {
        let base = i * channels;
        let to_u8 = |v: f32| (v.clamp(0.0, 1.0) * 255.0).round() as u8;
        match channels {
            1 => {
                let l = to_u8(buf[base]);
                rgba.extend_from_slice(&[l, l, l, 255]);
            }
            2 => {
                let l = to_u8(buf[base]);
                let a = to_u8(buf[base + 1]);
                rgba.extend_from_slice(&[l, l, l, a]);
            }
            3 => {
                rgba.extend_from_slice(&[
                    to_u8(buf[base]),
                    to_u8(buf[base + 1]),
                    to_u8(buf[base + 2]),
                    255,
                ]);
            }
            _ => {
                rgba.extend_from_slice(&[
                    to_u8(buf[base]),
                    to_u8(buf[base + 1]),
                    to_u8(buf[base + 2]),
                    to_u8(buf[base + 3]),
                ]);
            }
        }
    }

    let out = RgbaImage::from_raw(width, height, rgba)
        .ok_or_else(|| DecodeError::CorruptData("JXL pixel buffer size mismatch".to_string()))?;
    Ok(DynamicImage::ImageRgba8(out))
}

pub fn probe_jxl_dimensions(path: &Path) -> Option<(u32, u32)> {
    let image = JxlImage::builder().open(path).ok()?;
    Some((image.width(), image.height()))
}
