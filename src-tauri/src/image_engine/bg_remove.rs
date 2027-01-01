use crate::image_engine::decoder::DecodeError;
use image::{DynamicImage, Rgba, RgbaImage};
use serde::{Deserialize, Serialize};
use std::collections::VecDeque;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BgRemoveOptions {
    /// Foreground/background color distance threshold (5..100).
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
            tolerance: 34.0,
            feather: 3,
            background_mode: "transparent".to_string(),
            blur_radius: 10.0,
        }
    }
}

/// Pure-Rust offline edge-aware background remover.
/// 1. Samples the image border perimeter to learn dominant background color clusters.
/// 2. Flood-fills inward from all border pixels whose perceptual RGB distance falls inside tolerance.
/// 3. Smooths/feathers the alpha matte edge so hair/contours transition cleanly without jagged halos.
/// 4. Optionally replaces the removed background with solid color or portrait-bokeh blur.
pub fn remove_background(img: &DynamicImage, opts: &BgRemoveOptions) -> DynamicImage {
    let rgba = img.to_rgba8();
    let (w, h) = rgba.dimensions();
    if w < 4 || h < 4 {
        return img.clone();
    }

    let bg_samples = collect_border_samples(&rgba);
    if bg_samples.is_empty() {
        return img.clone();
    }
    let clusters = build_bg_clusters(&bg_samples, 4);

    // Map tolerance 5..100 -> perceptual RGB distance threshold ~18..145
    let tol_dist = 14.0 + opts.tolerance.clamp(5.0, 100.0) * 1.35;
    let tol_sq = tol_dist * tol_dist;

    let total = (w as usize) * (h as usize);
    let mut is_bg = vec![false; total];
    let mut queue: VecDeque<(u32, u32)> = VecDeque::with_capacity((w + h) as usize * 2);

    let pixel_matches_bg = |x: u32, y: u32| -> bool {
        let p = rgba.get_pixel(x, y).0;
        let r = p[0] as f32;
        let g = p[1] as f32;
        let b = p[2] as f32;
        clusters.iter().any(|c| color_dist_sq(r, g, b, c[0], c[1], c[2]) <= tol_sq)
    };

    // Seed flood-fill from all 4 image edges
    for x in 0..w {
        if pixel_matches_bg(x, 0) {
            let idx = x as usize;
            is_bg[idx] = true;
            queue.push_back((x, 0));
        }
        let by = h - 1;
        if pixel_matches_bg(x, by) {
            let idx = (by * w + x) as usize;
            if !is_bg[idx] {
                is_bg[idx] = true;
                queue.push_back((x, by));
            }
        }
    }
    for y in 1..(h - 1) {
        if pixel_matches_bg(0, y) {
            let idx = (y * w) as usize;
            if !is_bg[idx] {
                is_bg[idx] = true;
                queue.push_back((0, y));
            }
        }
        let rx = w - 1;
        if pixel_matches_bg(rx, y) {
            let idx = (y * w + rx) as usize;
            if !is_bg[idx] {
                is_bg[idx] = true;
                queue.push_back((rx, y));
            }
        }
    }

    // BFS connected-component fill
    while let Some((x, y)) = queue.pop_front() {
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
            if pixel_matches_bg(nx, ny) {
                is_bg[nidx] = true;
                queue.push_back((nx, ny));
            }
        }
    }

    // Convert binary mask -> float alpha matte (1 = foreground, 0 = background)
    let mut matte = vec![1.0_f32; total];
    for (i, &bg) in is_bg.iter().enumerate() {
        if bg {
            matte[i] = 0.0;
        }
    }

    // Feather edge matte for clean anti-aliased cutout
    let feather = opts.feather.min(12) as usize;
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
                // Transparent cutout PNG
                out.put_pixel(x, y, Rgba([fg[0], fg[1], fg[2], (a * 255.0).round() as u8]));
            }
        }
    }

    DynamicImage::ImageRgba8(out)
}

pub fn check_optional_onnx_model(app_data_dir: &std::path::Path) -> bool {
    let models_dir = app_data_dir.join("models");
    models_dir.join("rmbg-1.4.onnx").exists() || models_dir.join("u2net.onnx").exists()
}

fn collect_border_samples(img: &RgbaImage) -> Vec<[f32; 3]> {
    let (w, h) = img.dimensions();
    let step_x = (w / 48).max(1);
    let step_y = (h / 48).max(1);
    let mut samples = Vec::with_capacity(220);

    for x in (0..w).step_by(step_x as usize) {
        let top = img.get_pixel(x, 0).0;
        let bot = img.get_pixel(x, h - 1).0;
        samples.push([top[0] as f32, top[1] as f32, top[2] as f32]);
        samples.push([bot[0] as f32, bot[1] as f32, bot[2] as f32]);
    }
    for y in (0..h).step_by(step_y as usize) {
        let left = img.get_pixel(0, y).0;
        let right = img.get_pixel(w - 1, y).0;
        samples.push([left[0] as f32, left[1] as f32, left[2] as f32]);
        samples.push([right[0] as f32, right[1] as f32, right[2] as f32]);
    }
    samples
}

fn build_bg_clusters(samples: &[[f32; 3]], k: usize) -> Vec<[f32; 3]> {
    let n = samples.len();
    if n == 0 {
        return vec![[255.0, 255.0, 255.0]];
    }
    let k = k.min(n).max(1);
    let mut centroids: Vec<[f32; 3]> = (0..k).map(|i| samples[(i * n) / k]).collect();
    let mut assigns = vec![0usize; n];

    for _ in 0..8 {
        for (i, s) in samples.iter().enumerate() {
            let mut best = 0;
            let mut best_d = f32::MAX;
            for (ci, c) in centroids.iter().enumerate() {
                let d = color_dist_sq(s[0], s[1], s[2], c[0], c[1], c[2]);
                if d < best_d {
                    best_d = d;
                    best = ci;
                }
            }
            assigns[i] = best;
        }
        let mut sums = vec![[0.0_f32; 3]; k];
        let mut counts = vec![0usize; k];
        for (i, s) in samples.iter().enumerate() {
            let ci = assigns[i];
            sums[ci][0] += s[0];
            sums[ci][1] += s[1];
            sums[ci][2] += s[2];
            counts[ci] += 1;
        }
        for ci in 0..k {
            if counts[ci] > 0 {
                let c = counts[ci] as f32;
                centroids[ci] = [sums[ci][0] / c, sums[ci][1] / c, sums[ci][2] / c];
            }
        }
    }
    centroids
}

#[inline]
fn color_dist_sq(r1: f32, g1: f32, b1: f32, r2: f32, g2: f32, b2: f32) -> f32 {
    // Weighted perceptual RGB distance (fast approximation to CIE76)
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

    // Horizontal pass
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
    // Vertical pass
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
                Rgba([220, 40, 40, 255]) // red subject
            } else {
                Rgba([240, 240, 240, 255]) // light background
            }
        });
        let out = remove_background(&DynamicImage::ImageRgba8(img), &BgRemoveOptions::default()).to_rgba8();
        assert_eq!(out.get_pixel(2, 2).0[3], 0, "corner bg should be transparent");
        assert!(out.get_pixel(40, 40).0[3] > 240, "center subject should remain opaque");
    }
}
