use crate::image_engine::decoder::{apply_exif_orientation, DecodeError, DecoderRegistry};
use crate::image_engine::formats::detect_format;
use image::codecs::jpeg::JpegEncoder;
use image::codecs::png::{CompressionType, FilterType as PngFilter, PngEncoder};
use image::codecs::webp::WebPEncoder;
use image::{DynamicImage, ImageEncoder, RgbaImage};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::Path;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct EditRecipe {
    pub exposure: f32,    // -100..100
    pub brightness: f32,  // -100..100
    pub contrast: f32,    // -100..100
    pub saturation: f32,  // -100..100
    pub temperature: f32, // -100..100
    pub tint: f32,        // -100..100
    pub sharpness: f32,   // 0..100
    pub rotation: i32,    // 0, 90, 180, 270
    pub straighten: f32,  // -45..45 degrees free-angle straighten
    pub flip_h: bool,
    pub flip_v: bool,
    pub crop_x: f32, // 0..1
    pub crop_y: f32, // 0..1
    pub crop_w: f32, // 0..1
    pub crop_h: f32, // 0..1
    // Pro color & creative fields (all default 0 / false for backward compatibility with saved recipes)
    pub highlights: f32,      // -100..100
    pub shadows: f32,         // -100..100
    pub whites: f32,          // -100..100
    pub blacks: f32,          // -100..100
    pub vibrance: f32,        // -100..100
    pub clarity: f32,         // 0..100
    pub vignette: f32,        // -100..100
    pub grain: f32,           // 0..100
    pub fade: f32,            // 0..100
    pub blur: f32,            // 0..100
    pub black_and_white: bool,
}

impl Default for EditRecipe {
    fn default() -> Self {
        Self {
            exposure: 0.0,
            brightness: 0.0,
            contrast: 0.0,
            saturation: 0.0,
            temperature: 0.0,
            tint: 0.0,
            sharpness: 0.0,
            rotation: 0,
            straighten: 0.0,
            flip_h: false,
            flip_v: false,
            crop_x: 0.0,
            crop_y: 0.0,
            crop_w: 1.0,
            crop_h: 1.0,
            highlights: 0.0,
            shadows: 0.0,
            whites: 0.0,
            blacks: 0.0,
            vibrance: 0.0,
            clarity: 0.0,
            vignette: 0.0,
            grain: 0.0,
            fade: 0.0,
            blur: 0.0,
            black_and_white: false,
        }
    }
}

pub fn apply_recipe(img: DynamicImage, recipe: &EditRecipe) -> DynamicImage {
    // 1. Geometry: rotate & flip
    let norm_rot = ((recipe.rotation % 360) + 360) % 360;
    let mut work = match norm_rot {
        90 => img.rotate90(),
        180 => img.rotate180(),
        270 => img.rotate270(),
        _ => img,
    };
    if recipe.flip_h {
        work = work.fliph();
    }
    if recipe.flip_v {
        work = work.flipv();
    }

    // 1b. Free-angle straighten (-45..45 deg) with bilinear sampling and subtle zoom-to-fill
    if recipe.straighten.abs() > 0.05 {
        work = rotate_straighten_bilinear(&work, recipe.straighten.clamp(-45.0, 45.0));
    }

    // 2. Crop (normalized 0..1)
    let cx = recipe.crop_x.clamp(0.0, 0.99);
    let cy = recipe.crop_y.clamp(0.0, 0.99);
    let cw = recipe.crop_w.clamp(0.01, 1.0 - cx);
    let ch = recipe.crop_h.clamp(0.01, 1.0 - cy);
    if cx > 0.001 || cy > 0.001 || cw < 0.999 || ch < 0.999 {
        let w = work.width();
        let h = work.height();
        let px = (cx * w as f32).round() as u32;
        let py = (cy * h as f32).round() as u32;
        let pw = ((cw * w as f32).round() as u32).max(1).min(w.saturating_sub(px));
        let ph = ((ch * h as f32).round() as u32).max(1).min(h.saturating_sub(py));
        if pw > 0 && ph > 0 {
            work = work.crop_imm(px, py, pw, ph);
        }
    }

    // 3. Per-pixel color & tonal adjustments
    let exp_mult = 2.0_f32.powf(recipe.exposure / 50.0);
    let bright_offset = recipe.brightness / 100.0 * 0.5;
    let contrast_factor = {
        let c = recipe.contrast.clamp(-100.0, 100.0);
        let scaled = c * 1.28;
        (259.0 * (scaled + 255.0)) / (255.0 * (259.0 - scaled))
    };
    let sat_mult = 1.0 + recipe.saturation / 100.0;
    let temp = recipe.temperature / 100.0 * 0.18;
    let tint = recipe.tint / 100.0 * 0.14;

    let mut rgba: RgbaImage = work.to_rgba8();
    let needs_tone = recipe.exposure.abs() > 0.01
        || recipe.brightness.abs() > 0.01
        || recipe.contrast.abs() > 0.01
        || recipe.saturation.abs() > 0.01
        || recipe.temperature.abs() > 0.01
        || recipe.tint.abs() > 0.01;

    if needs_tone {
        for px in rgba.pixels_mut() {
            let mut r = px[0] as f32 / 255.0;
            let mut g = px[1] as f32 / 255.0;
            let mut b = px[2] as f32 / 255.0;

            // Exposure & brightness
            r = r * exp_mult + bright_offset;
            g = g * exp_mult + bright_offset;
            b = b * exp_mult + bright_offset;

            // Temperature (warm R / cool B) & Tint (green/magenta)
            r += temp + tint * 0.4;
            g -= tint * 0.6;
            b -= temp - tint * 0.4;

            // Contrast around mid-gray
            r = (r - 0.5) * contrast_factor + 0.5;
            g = (g - 0.5) * contrast_factor + 0.5;
            b = (b - 0.5) * contrast_factor + 0.5;

            // Saturation around Rec.709 luminance
            let lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
            r = lum + (r - lum) * sat_mult;
            g = lum + (g - lum) * sat_mult;
            b = lum + (b - lum) * sat_mult;

            px[0] = (r.clamp(0.0, 1.0) * 255.0).round() as u8;
            px[1] = (g.clamp(0.0, 1.0) * 255.0).round() as u8;
            px[2] = (b.clamp(0.0, 1.0) * 255.0).round() as u8;
        }
    }

    let mut out = DynamicImage::ImageRgba8(rgba);

    // 4. Optional unsharp mask
    if recipe.sharpness > 0.5 {
        let sigma = 0.5 + (recipe.sharpness / 100.0) * 1.5;
        let threshold = 4;
        out = out.unsharpen(sigma, threshold);
    }

    // 5. Pro tonal, vibrance, clarity, vignette, grain, fade, B&W & blur effects
    out = crate::image_engine::pro_editor::apply_pro_effects(out, recipe);

    out
}

pub fn export_edited_image(
    source_path: &Path,
    dest_path: &Path,
    orientation: Option<u32>,
    recipe: &EditRecipe,
    format: &str,
    quality: u8,
) -> Result<(), DecodeError> {
    let detected = detect_format(source_path).map_err(|err| DecodeError::Io(err.to_string()))?;
    let registry = DecoderRegistry::default();
    let img = registry.decode(source_path, &detected, None)?;
    let oriented = apply_exif_orientation(img, orientation);
    let edited = apply_recipe(oriented, recipe);

    let encoded = match format.to_ascii_lowercase().as_str() {
        "png" => {
            let rgba = edited.to_rgba8();
            let (w, h) = rgba.dimensions();
            let mut buf = Vec::new();
            PngEncoder::new_with_quality(&mut buf, CompressionType::Default, PngFilter::Adaptive)
                .write_image(rgba.as_raw(), w, h, image::ExtendedColorType::Rgba8)
                .map_err(|err| DecodeError::CorruptData(format!("PNG export failed: {err}")))?;
            buf
        }
        "webp" => {
            let rgba = edited.to_rgba8();
            let (w, h) = rgba.dimensions();
            let mut buf = Vec::new();
            WebPEncoder::new_lossless(&mut buf)
                .write_image(rgba.as_raw(), w, h, image::ExtendedColorType::Rgba8)
                .map_err(|err| DecodeError::CorruptData(format!("WebP export failed: {err}")))?;
            buf
        }
        _ => {
            let rgb = edited.to_rgb8();
            let (w, h) = rgb.dimensions();
            let mut buf = Vec::new();
            JpegEncoder::new_with_quality(&mut buf, quality.clamp(10, 100))
                .write_image(rgb.as_raw(), w, h, image::ExtendedColorType::Rgb8)
                .map_err(|err| DecodeError::CorruptData(format!("JPEG export failed: {err}")))?;
            buf
        }
    };

    if let Some(parent) = dest_path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    // Atomic write to avoid corrupting output if interrupted
    let tmp = dest_path.with_extension("export.tmp");
    fs::write(&tmp, encoded).map_err(|err| DecodeError::Io(format!("Write failed: {err}")))?;
    if let Err(err) = fs::rename(&tmp, dest_path) {
        let _ = fs::remove_file(&tmp);
        return Err(DecodeError::Io(format!("Finalize export failed: {err}")));
    }

    Ok(())
}

/// Bilinear free-angle rotation around image center with safe zoom-to-fill so no black triangles appear.
fn rotate_straighten_bilinear(img: &DynamicImage, degrees: f32) -> DynamicImage {
    let rgba = img.to_rgba8();
    let (w, h) = rgba.dimensions();
    if w < 2 || h < 2 {
        return img.clone();
    }
    let rad = degrees.to_radians();
    let cos_a = rad.cos();
    let sin_a = rad.sin();
    let abs_cos = cos_a.abs();
    let abs_sin = sin_a.abs();

    // Exact inscribed rectangle zoom factor so rotated output fills the frame cleanly
    let wf = w as f32;
    let hf = h as f32;
    let scale = (abs_cos + (hf / wf) * abs_sin).max((wf / hf) * abs_sin + abs_cos);

    let cx = (wf - 1.0) * 0.5;
    let cy = (hf - 1.0) * 0.5;

    let mut out = RgbaImage::new(w, h);
    for y in 0..h {
        let dy = (y as f32 - cy) / scale;
        for x in 0..w {
            let dx = (x as f32 - cx) / scale;
            // Inverse rotate back into source image space
            let sx = dx * cos_a + dy * sin_a + cx;
            let sy = -dx * sin_a + dy * cos_a + cy;

            let x0 = sx.floor().clamp(0.0, wf - 1.0) as u32;
            let y0 = sy.floor().clamp(0.0, hf - 1.0) as u32;
            let x1 = (x0 + 1).min(w - 1);
            let y1 = (y0 + 1).min(h - 1);
            let fx = (sx - x0 as f32).clamp(0.0, 1.0);
            let fy = (sy - y0 as f32).clamp(0.0, 1.0);

            let p00 = rgba.get_pixel(x0, y0).0;
            let p10 = rgba.get_pixel(x1, y0).0;
            let p01 = rgba.get_pixel(x0, y1).0;
            let p11 = rgba.get_pixel(x1, y1).0;

            let mut px = [0u8; 4];
            for c in 0..4 {
                let top = p00[c] as f32 * (1.0 - fx) + p10[c] as f32 * fx;
                let bot = p01[c] as f32 * (1.0 - fx) + p11[c] as f32 * fx;
                px[c] = (top * (1.0 - fy) + bot * fy).round().clamp(0.0, 255.0) as u8;
            }
            out.put_pixel(x, y, image::Rgba(px));
        }
    }
    DynamicImage::ImageRgba8(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::{ImageBuffer, Rgb};

    #[test]
    fn recipe_adjustments_and_crop_transform_image() {
        let img = DynamicImage::ImageRgb8(ImageBuffer::from_pixel(100, 50, Rgb([100, 100, 100])));
        let recipe = EditRecipe {
            brightness: 25.0,
            rotation: 90,
            crop_w: 0.5,
            crop_h: 0.5,
            ..Default::default()
        };
        let out = apply_recipe(img, &recipe);
        assert_eq!(out.width(), 25);
        assert_eq!(out.height(), 50);
        let px = out.to_rgba8().get_pixel(0, 0).0;
        assert!(px[0] > 110, "brightness should lift gray pixel");
    }

    #[test]
    fn straighten_preserves_dimensions_without_panicking() {
        let img = DynamicImage::ImageRgb8(ImageBuffer::from_pixel(80, 60, Rgb([120, 140, 160])));
        let recipe = EditRecipe {
            straighten: 12.5,
            ..Default::default()
        };
        let out = apply_recipe(img, &recipe);
        assert_eq!(out.width(), 80);
        assert_eq!(out.height(), 60);
        assert_eq!(out.to_rgba8().get_pixel(40, 30).0[0], 120);
    }
}
