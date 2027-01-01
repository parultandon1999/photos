use crate::image_engine::decoder::DecodeError;
use crate::image_engine::editor::EditRecipe;
use image::{DynamicImage, Rgba, RgbaImage};
use serde::{Deserialize, Serialize};
use std::path::Path;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AutoEnhanceSuggestion {
    pub exposure: f32,
    pub brightness: f32,
    pub contrast: f32,
    pub highlights: f32,
    pub shadows: f32,
    pub vibrance: f32,
    pub sharpness: f32,
}

/// Analyze image luminance distribution and saturation to compute an intelligent one-click
/// Auto Enhance adjustment suggestion (pure Rust, zero cloud).
pub fn analyze_auto_enhance(img: &DynamicImage) -> AutoEnhanceSuggestion {
    let small = img.thumbnail(320, 320).to_rgba8();
    let mut lum_hist = [0u32; 256];
    let mut sat_sum = 0.0_f64;
    let mut count = 0u64;

    for px in small.pixels() {
        let r = px[0] as f32;
        let g = px[1] as f32;
        let b = px[2] as f32;
        let lum = (0.2126 * r + 0.7152 * g + 0.0722 * b).round().clamp(0.0, 255.0) as usize;
        lum_hist[lum] += 1;
        let max_c = r.max(g).max(b);
        let min_c = r.min(g).min(b);
        if max_c > 1.0 {
            sat_sum += ((max_c - min_c) / max_c) as f64;
        }
        count += 1;
    }

    if count == 0 {
        return AutoEnhanceSuggestion {
            exposure: 0.0, brightness: 0.0, contrast: 0.0, highlights: 0.0, shadows: 0.0, vibrance: 0.0, sharpness: 0.0,
        };
    }

    let percentile = |pct: f64| -> f32 {
        let target = (count as f64 * pct) as u64;
        let mut acc = 0u64;
        for (i, &c) in lum_hist.iter().enumerate() {
            acc += c as u64;
            if acc >= target {
                return i as f32;
            }
        }
        255.0
    };

    let p02 = percentile(0.02);
    let p50 = percentile(0.50);
    let p98 = percentile(0.98);
    let dynamic_range = (p98 - p02).max(1.0);
    let avg_sat = (sat_sum / count as f64) as f32;

    let exposure = ((128.0 - p50) * 0.25).clamp(-22.0, 22.0).round();
    let contrast = if dynamic_range < 185.0 {
        ((195.0 - dynamic_range) * 0.22).clamp(4.0, 26.0).round()
    } else {
        6.0
    };
    let shadows = if p02 > 18.0 { -12.0 } else { ((24.0 - p02) * 0.9).clamp(6.0, 26.0).round() };
    let highlights = if p98 > 238.0 { -22.0 } else { -6.0 };
    let vibrance = if avg_sat < 0.35 {
        ((0.40 - avg_sat) * 70.0).clamp(8.0, 28.0).round()
    } else {
        6.0
    };

    AutoEnhanceSuggestion {
        exposure,
        brightness: 0.0,
        contrast,
        highlights,
        shadows,
        vibrance,
        sharpness: 12.0,
    }
}

/// Apply advanced pro adjustments (highlights, shadows, vibrance, clarity, vignette, grain,
/// fade, B&W, blur) on top of the base edited image.
pub fn apply_pro_effects(mut img: DynamicImage, recipe: &EditRecipe) -> DynamicImage {
    let needs_pixel = recipe.highlights.abs() > 0.1
        || recipe.shadows.abs() > 0.1
        || recipe.whites.abs() > 0.1
        || recipe.blacks.abs() > 0.1
        || recipe.vibrance.abs() > 0.1
        || recipe.fade > 0.1
        || recipe.vignette.abs() > 0.1
        || recipe.grain > 0.1
        || recipe.black_and_white;

    if needs_pixel {
        let mut rgba: RgbaImage = img.to_rgba8();
        let (w, h) = rgba.dimensions();
        let cx = w as f32 / 2.0;
        let cy = h as f32 / 2.0;
        let max_r = (cx * cx + cy * cy).sqrt().max(1.0);

        let hi = recipe.highlights / 100.0 * 0.38;
        let sh = recipe.shadows / 100.0 * 0.38;
        let wh = recipe.whites / 100.0 * 0.28;
        let bk = recipe.blacks / 100.0 * 0.28;
        let vib = recipe.vibrance / 100.0;
        let fade = recipe.fade / 100.0 * 0.18;
        let vig = recipe.vignette / 100.0;
        let grain = recipe.grain / 100.0 * 0.16;

        for (x, y, px) in rgba.enumerate_pixels_mut() {
            let p = px.0;
            let mut r = p[0] as f32 / 255.0;
            let mut g = p[1] as f32 / 255.0;
            let mut b = p[2] as f32 / 255.0;

            let lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;

            // Smooth highlight / shadow / white / black masks
            let shadow_w = (1.0 - lum).powi(2);
            let highlight_w = lum.powi(2);
            let tone_delta = sh * shadow_w + hi * highlight_w + bk * shadow_w.powi(2) + wh * highlight_w.powi(2);
            r += tone_delta;
            g += tone_delta;
            b += tone_delta;

            // Vibrance (protects already-saturated colors & skin tones)
            if vib.abs() > 0.001 {
                let max_c = r.max(g).max(b);
                let min_c = r.min(g).min(b);
                let sat = max_c - min_c;
                let boost = vib * (1.0 - sat);
                let new_lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
                r = new_lum + (r - new_lum) * (1.0 + boost);
                g = new_lum + (g - new_lum) * (1.0 + boost);
                b = new_lum + (b - new_lum) * (1.0 + boost);
            }

            // B&W mix
            if recipe.black_and_white {
                let gray = 0.299 * r + 0.587 * g + 0.114 * b;
                r = gray;
                g = gray;
                b = gray;
            }

            // Matte fade lifts shadows slightly
            if fade > 0.001 {
                r = r * (1.0 - fade) + fade;
                g = g * (1.0 - fade) + fade;
                b = b * (1.0 - fade) + fade;
            }

            // Radial vignette (negative darkens edges, positive brightens edges)
            if vig.abs() > 0.001 {
                let dx = x as f32 - cx;
                let dy = y as f32 - cy;
                let norm = ((dx * dx + dy * dy).sqrt() / max_r).clamp(0.0, 1.0);
                let factor = 1.0 + vig * norm.powf(2.1) * 0.75;
                r *= factor;
                g *= factor;
                b *= factor;
            }

            // Deterministic film grain hash
            if grain > 0.001 {
                let hash = (x.wrapping_mul(374761393))
                    .wrapping_add(y.wrapping_mul(668265263)) as f32;
                let noise = ((hash.sin() * 43758.5453).fract() - 0.5) * grain;
                r += noise;
                g += noise;
                b += noise;
            }

            *px = Rgba([
                (r.clamp(0.0, 1.0) * 255.0).round() as u8,
                (g.clamp(0.0, 1.0) * 255.0).round() as u8,
                (b.clamp(0.0, 1.0) * 255.0).round() as u8,
                p[3],
            ]);
        }

        img = DynamicImage::ImageRgba8(rgba);
    }

    // Clarity (large-radius unsharp local contrast)
    if recipe.clarity.abs() > 0.5 {
        let sigma = 2.6;
        if recipe.clarity > 0.0 {
            img = img.unsharpen(sigma, (recipe.clarity / 25.0).round() as i32);
        }
    }

    // Soft blur / dreamy focus
    if recipe.blur > 0.5 {
        let sigma = (recipe.blur / 100.0) * 8.0;
        img = img.blur(sigma);
    }

    img
}

pub fn decode_for_editing(path: &Path, orientation: Option<u32>, max_dim: Option<u32>) -> Result<DynamicImage, DecodeError> {
    let detected = crate::image_engine::formats::detect_format(path)
        .map_err(|e| DecodeError::Io(e.to_string()))?;
    let img = crate::image_engine::decoder::DecoderRegistry::default()
        .decode(path, &detected, max_dim)?;
    Ok(crate::image_engine::decoder::apply_exif_orientation(img, orientation))
}
