//! Full pure-Rust Camera RAW sensor demosaicing via `rawler` (CR2, CR3, NEF, ARW, DNG, RAF, ORF, RW2, PEF).

use crate::image_engine::decoder::DecodeError;
use image::{DynamicImage, RgbImage};
use rawler::imgop::develop::RawDevelop;
use std::path::Path;

/// Decode and demosaic a camera RAW file into an 8-bit sRGB `DynamicImage`.
/// Falls back cleanly with a descriptive error so callers can try WIC or embedded JPEG preview.
pub fn decode_raw_sensor(path: &Path) -> Result<DynamicImage, DecodeError> {
    let raw = rawler::decode_file(path)
        .map_err(|err| DecodeError::CorruptData(format!("RAW decode failed: {err}")))?;

    let developed = RawDevelop::default()
        .develop_image(raw)
        .map_err(|err| DecodeError::CorruptData(format!("RAW develop failed: {err}")))?;

    let w = developed.width as u32;
    let h = developed.height as u32;
    let ch = developed.channels;
    if w == 0 || h == 0 || (ch != 3 && ch != 4) {
        return Err(DecodeError::CorruptData(format!(
            "Unexpected RAW developed dimensions: {w}x{h}x{ch}"
        )));
    }

    let mut rgb = RgbImage::new(w, h);
    let data = &developed.data;
    if data.len() < (w as usize * h as usize * ch) {
        return Err(DecodeError::CorruptData("RAW buffer truncated".to_string()));
    }

    for y in 0..h {
        let row = y as usize * w as usize * ch;
        for x in 0..w {
            let idx = row + x as usize * ch;
            let r = (data[idx].clamp(0.0, 1.0) * 255.0).round() as u8;
            let g = (data[idx + 1].clamp(0.0, 1.0) * 255.0).round() as u8;
            let b = (data[idx + 2].clamp(0.0, 1.0) * 255.0).round() as u8;
            rgb.put_pixel(x, y, image::Rgb([r, g, b]));
        }
    }

    Ok(DynamicImage::ImageRgb8(rgb))
}
