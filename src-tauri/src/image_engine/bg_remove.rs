use crate::image_engine::decoder::DecodeError;
use image::{DynamicImage, Rgba, RgbaImage};
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, VecDeque};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BgRemoveOptions {
    /// Sensitivity (5..100). Lower = stricter background match; higher = removes broader gradients.
    pub tolerance: f32,
    /// Soft alpha edge feather radius in pixels (0..12).
    pub feather: u32,
    /// Background mode: "transparent" | "white" | "black" | "warm" | "blur"
    pub background_mode: String,
    /// Blur strength when background_mode == "blur" (1..20).
    pub blur_radius: f32,
}

impl Default for BgRemoveOptions {
    fn default() -> Self {
        Self {
            tolerance: 26.0,
            feather: 2,
            background_mode: "transparent".to_string(),
            blur_radius: 10.0,
        }
    }
}

/// Safe edge-aware offline background remover.
/// - Samples top/left/right border pixels (avoiding the bottom edge where subjects usually stand).
/// - Picks only the dominant background color mode (plus a 2nd mode only if >= 28% of border pixels).
/// - Uses BOTH global distance to the dominant background AND a local step edge barrier so the
///   flood-fill stops cleanly at subject contours instead of leaking across the entire photo.
/// - Includes a center-subject safety guard so an overly high tolerance never wipes out the photo.
pub fn remove_background(img: &DynamicImage, opts: &BgRemoveOptions) -> DynamicImage {
    try_remove_background(img, opts).unwrap_or_else(|_| img.clone())
}

pub fn try_remove_background(img: &DynamicImage, opts: &BgRemoveOptions) -> Result<DynamicImage, String> {
    let rgba = img.to_rgba8();
    let (w, h) = rgba.dimensions();
    if w < 8 || h < 8 {
        return Ok(img.clone());
    }

    let bg_modes = dominant_border_colors(&rgba);
    if bg_modes.is_empty() {
        return Err("Could not detect a clear background along the image edges.".to_string());
    }

    // Conservative perceptual distance mapping (default tol=26 -> dist ~20, max tol=100 -> ~62)
    let tol = opts.tolerance.clamp(5.0, 100.0);
    let global_dist = 7.0 + tol * 0.52;
    let global_sq = global_dist * global_dist;
    // Local step barrier stops fill from bleeding across crisp edges into the subject
    let edge_step_dist = 6.0 + tol * 0.34;
    let edge_step_sq = edge_step_dist * edge_step_dist;

    let total = (w as usize) * (h as usize);
    let mut is_bg = vec![false; total];
    let mut queue: VecDeque<(u32, u32)> = VecDeque::with_capacity((w + h) as usize * 2);

    let matches_bg_color = |p: [u8; 4]| -> bool {
        let r = p[0] as f32;
        let g = p[1] as f32;
        let b = p[2] as f32;
        bg_modes.iter().any(|c| color_dist_sq(r, g, b, c[0], c[1], c[2]) <= global_sq)
    };

    // Seed from top, left, and right borders (skip bottom edge to avoid erasing grounded subjects)
    for x in 0..w {
        let p = rgba.get_pixel(x, 0).0;
        if matches_bg_color(p) {
            is_bg[x as usize] = true;
            queue.push_back((x, 0));
        }
    }
    for y in 1..((h as f32 * 0.92) as u32).max(1) {
        let lp = rgba.get_pixel(0, y).0;
        let lidx = (y * w) as usize;
        if !is_bg[lidx] && matches_bg_color(lp) {
            is_bg[lidx] = true;
            queue.push_back((0, y));
        }
        let rx = w - 1;
        let rp = rgba.get_pixel(rx, y).0;
        let ridx = (y * w + rx) as usize;
        if !is_bg[ridx] && matches_bg_color(rp) {
            is_bg[ridx] = true;
            queue.push_back((rx, y));
        }
    }

    if queue.is_empty() {
        return Err("No uniform background matched along the borders. Try increasing Tolerance slightly.".to_string());
    }

    // Edge-barrier BFS flood-fill
    while let Some((x, y)) = queue.pop_front() {
        let curr = rgba.get_pixel(x, y).0;
        let neighbors = [
            (x.wrapping_sub(1), y, x > 0),
            (x + 1, y, x + 1 < w),
            (x, y.wrapping_sub(1), y > 0),
            (x, y + 1, y + 1 < h),
        ];
        for (nx, ny, ok) in neighbors {
            if !ok {
                continue;
            }
            let nidx = (ny * w + nx) as usize;
            if is_bg[nidx] {
                continue;
            }
            let next = rgba.get_pixel(nx, ny).0;
            // Must both match the dominant background color AND not cross a sharp local edge
            let local_sq = color_dist_sq(
                curr[0] as f32,
                curr[1] as f32,
                curr[2] as f32,
                next[0] as f32,
                next[1] as f32,
                next[2] as f32,
            );
            if local_sq <= edge_step_sq && matches_bg_color(next) {
                is_bg[nidx] = true;
                queue.push_back((nx, ny));
            }
        }
    }

    // Safety guard: refuse to wipe out the entire photo or the central subject area
    let removed_count = is_bg.iter().filter(|&&b| b).count();
    let removed_ratio = removed_count as f32 / total as f32;

    let cx0 = (w as f32 * 0.30) as u32;
    let cx1 = (w as f32 * 0.70) as u32;
    let cy0 = (h as f32 * 0.30) as u32;
    let cy1 = (h as f32 * 0.70) as u32;
    let mut center_total = 0usize;
    let mut center_removed = 0usize;
    for y in cy0..cy1 {
        for x in cx0..cx1 {
            center_total += 1;
            if is_bg[(y * w + x) as usize] {
                center_removed += 1;
            }
        }
    }
    let center_ratio = if center_total > 0 {
        center_removed as f32 / center_total as f32
    } else {
        0.0
    };

    if removed_ratio > 0.88 || center_ratio > 0.82 {
        return Err(
            "Background remover detected too much of the subject as background (busy scene or high tolerance). Lower Tolerance and try again."
                .to_string(),
        );
    }

    // Build soft alpha matte (1 = foreground, 0 = background)
    let mut matte = vec![1.0_f32; total];
    for (i, &bg) in is_bg.iter().enumerate() {
        if bg {
            matte[i] = 0.0;
        }
    }

    let feather = opts.feather.min(10) as usize;
    if feather > 0 {
        matte = box_blur_alpha(&matte, w as usize, h as usize, feather);
    }

    let mut out = RgbaImage::new(w, h);
    let blurred_bg = if opts.background_mode == "blur" {
        Some(img.blur(opts.blur_radius.clamp(1.0, 24.0)).to_rgba8())
    } else {
        None
    };

    let solid_bg: Option<[u8; 3]> = match opts.background_mode.as_str() {
        "white" => Some([255, 255, 255]),
        "black" => Some([14, 14, 13]),
        "warm" => Some([245, 244, 240]),
        _ => None,
    };

    for y in 0..h {
        for x in 0..w {
            let idx = (y * w + x) as usize;
            let a = matte[idx].clamp(0.0, 1.0);
            let fg = rgba.get_pixel(x, y).0;

            if let Some(ref bg_img) = blurred_bg {
                let bg = bg_img.get_pixel(x, y).0;
                out.put_pixel(
                    x,
                    y,
                    Rgba([
                        blend_ch(fg[0], bg[0], a),
                        blend_ch(fg[1], bg[1], a),
                        blend_ch(fg[2], bg[2], a),
                        255,
                    ]),
                );
            } else if let Some(bg) = solid_bg {
                out.put_pixel(
                    x,
                    y,
                    Rgba([
                        blend_ch(fg[0], bg[0], a),
                        blend_ch(fg[1], bg[1], a),
                        blend_ch(fg[2], bg[2], a),
                        255,
                    ]),
                );
            } else {
                out.put_pixel(x, y, Rgba([fg[0], fg[1], fg[2], (a * 255.0).round() as u8]));
            }
        }
    }

    Ok(DynamicImage::ImageRgba8(out))
}

pub fn check_optional_onnx_model(app_data_dir: &std::path::Path) -> bool {
    let models_dir = app_data_dir.join("models");
    models_dir.join("rmbg-1.4.onnx").exists() || models_dir.join("u2net.onnx").exists()
}

/// Quantize border pixels into coarse RGB buckets (size 16) and select only the dominant mode
/// (plus a second mode only when it covers >= 28% of border samples).
fn dominant_border_colors(img: &RgbaImage) -> Vec<[f32; 3]> {
    let (w, h) = img.dimensions();
    let step_x = (w / 64).max(1);
    let step_y = (h / 64).max(1);

    let mut buckets: HashMap<(u8, u8, u8), (u64, f64, f64, f64)> = HashMap::new();
    let mut total = 0u64;

    let mut push = |p: [u8; 4]| {
        let key = (p[0] / 16, p[1] / 16, p[2] / 16);
        let entry = buckets.entry(key).or_insert((0, 0.0, 0.0, 0.0));
        entry.0 += 1;
        entry.1 += p[0] as f64;
        entry.2 += p[1] as f64;
        entry.3 += p[2] as f64;
        total += 1;
    };

    for x in (0..w).step_by(step_x as usize) {
        push(img.get_pixel(x, 0).0);
    }
    let side_limit = ((h as f32 * 0.85) as u32).max(1);
    for y in (1..side_limit).step_by(step_y as usize) {
        push(img.get_pixel(0, y).0);
        push(img.get_pixel(w - 1, y).0);
    }

    if total == 0 {
        return Vec::new();
    }

    let mut ranked: Vec<(u64, [f32; 3])> = buckets
        .into_values()
        .map(|(cnt, sr, sg, sb)| {
            let c = cnt as f64;
            (cnt, [(sr / c) as f32, (sg / c) as f32, (sb / c) as f32])
        })
        .collect();
    ranked.sort_by(|a, b| b.0.cmp(&a.0));

    let mut modes = vec![ranked[0].1];
    // Include 2nd color mode only if it is clearly another major background tone
    if ranked.len() > 1 && (ranked[1].0 as f64 / total as f64) >= 0.28 {
        modes.push(ranked[1].1);
    }
    modes
}

#[inline]
fn color_dist_sq(r1: f32, g1: f32, b1: f32, r2: f32, g2: f32, b2: f32) -> f32 {
    let dr = r1 - r2;
    let dg = g1 - g2;
    let db = b1 - b2;
    0.299 * dr * dr + 0.587 * dg * dg + 0.114 * db * db
}

#[inline]
fn blend_ch(fg: u8, bg: u8, alpha: f32) -> u8 {
    ((fg as f32 * alpha) + (bg as f32 * (1.0 - alpha))).round().clamp(0.0, 255.0) as u8
}

fn box_blur_alpha(src: &[f32], w: usize, h: usize, radius: usize) -> Vec<f32> {
    let mut temp = vec![0.0_f32; w * h];
    let mut dst = vec![0.0_f32; w * h];
    let r = radius as isize;

    for y in 0..h {
        let row = y * w;
        for x in 0..w {
            let mut sum = 0.0_f32;
            let mut cnt = 0.0_f32;
            for dx in -r..=r {
                let nx = x as isize + dx;
                if nx >= 0 && nx < w as isize {
                    sum += src[row + nx as usize];
                    cnt += 1.0;
                }
            }
            temp[row + x] = sum / cnt;
        }
    }
    for y in 0..h {
        for x in 0..w {
            let mut sum = 0.0_f32;
            let mut cnt = 0.0_f32;
            for dy in -r..=r {
                let ny = y as isize + dy;
                if ny >= 0 && ny < h as isize {
                    sum += temp[ny as usize * w + x];
                    cnt += 1.0;
                }
            }
            dst[y * w + x] = sum / cnt;
        }
    }
    dst
}

pub fn encode_rgba_png(img: &DynamicImage) -> Result<Vec<u8>, DecodeError> {
    crate::image_engine::decoder::encode_as_png_bytes(img)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn removes_solid_background_and_preserves_subject() {
        let img = RgbaImage::from_fn(80, 80, |x, y| {
            if x >= 25 && x < 55 && y >= 25 && y < 55 {
                Rgba([220, 40, 40, 255])
            } else {
                Rgba([240, 240, 240, 255])
            }
        });
        let out = try_remove_background(&DynamicImage::ImageRgba8(img), &BgRemoveOptions::default())
            .expect("should succeed")
            .to_rgba8();
        assert_eq!(out.get_pixel(2, 2).0[3], 0, "corner bg should be transparent");
        assert!(out.get_pixel(40, 40).0[3] > 240, "center subject should remain opaque");
    }

    #[test]
    fn refuses_to_wipe_entire_uniform_image() {
        let img = RgbaImage::from_pixel(64, 64, Rgba([240, 240, 240, 255]));
        let res = try_remove_background(&DynamicImage::ImageRgba8(img), &BgRemoveOptions::default());
        assert!(res.is_err(), "safety guard must prevent wiping entire image");
    }
}
