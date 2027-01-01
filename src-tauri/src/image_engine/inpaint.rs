use image::{DynamicImage, Rgba, RgbaImage};
use serde::{Deserialize, Serialize};
use std::collections::VecDeque;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BrushStroke {
    /// Normalized points in 0..1 image coordinates.
    pub points: Vec<[f32; 2]>,
    /// Normalized brush radius relative to max(width, height).
    pub radius: f32,
}

/// Real pure-Rust offline object/blemish eraser using iterative boundary-seeded harmonic diffusion
/// inpainting (Telea-style inward propagation). Cleanly removes dust spots, blemishes, text,
/// watermarks, and wires completely offline with zero external model downloads!
pub fn inpaint_brush_strokes(img: &DynamicImage, strokes: &[BrushStroke]) -> DynamicImage {
    if strokes.is_empty() {
        return img.clone();
    }
    let mut rgba = img.to_rgba8();
    let (w, h) = rgba.dimensions();
    if w < 4 || h < 4 {
        return img.clone();
    }

    let mask = rasterize_mask(w, h, strokes);
    inpaint_masked(&mut rgba, &mask);
    DynamicImage::ImageRgba8(rgba)
}

/// Privacy blur/redact brush — smoothly blurs painted regions instead of removing them.
pub fn blur_brush_strokes(img: &DynamicImage, strokes: &[BrushStroke], sigma: f32) -> DynamicImage {
    if strokes.is_empty() {
        return img.clone();
    }
    let (w, h) = (img.width(), img.height());
    let mask = rasterize_mask(w, h, strokes);
    let mut rgba = img.to_rgba8();
    let blurred = img.blur(sigma.clamp(2.0, 24.0)).to_rgba8();

    for y in 0..h {
        for x in 0..w {
            if mask[(y * w + x) as usize] {
                rgba.put_pixel(x, y, *blurred.get_pixel(x, y));
            }
        }
    }
    DynamicImage::ImageRgba8(rgba)
}

fn rasterize_mask(w: u32, h: u32, strokes: &[BrushStroke]) -> Vec<bool> {
    let mut mask = vec![false; (w * h) as usize];
    let scale = w.max(h) as f32;

    for stroke in strokes {
        let r_px = (stroke.radius * scale).clamp(2.0, 180.0);
        let r_sq = r_px * r_px;
        let ri = r_px.ceil() as i32;

        let stamp = |cx: f32, cy: f32, mask: &mut [bool]| {
            let x0 = (cx as i32 - ri).max(0);
            let x1 = (cx as i32 + ri).min(w as i32 - 1);
            let y0 = (cy as i32 - ri).max(0);
            let y1 = (cy as i32 + ri).min(h as i32 - 1);
            for y in y0..=y1 {
                let dy = y as f32 - cy;
                for x in x0..=x1 {
                    let dx = x as f32 - cx;
                    if dx * dx + dy * dy <= r_sq {
                        mask[(y as u32 * w + x as u32) as usize] = true;
                    }
                }
            }
        };

        for pair in stroke.points.windows(2) {
            let ax = pair[0][0] * w as f32;
            let ay = pair[0][1] * h as f32;
            let bx = pair[1][0] * w as f32;
            let by = pair[1][1] * h as f32;
            let dist = ((bx - ax).powi(2) + (by - ay).powi(2)).sqrt();
            let steps = (dist / (r_px * 0.35).max(1.0)).ceil() as usize;
            for i in 0..=steps {
                let t = if steps == 0 { 0.0 } else { i as f32 / steps as f32 };
                stamp(ax + (bx - ax) * t, ay + (by - ay) * t, &mut mask);
            }
        }
        if stroke.points.len() == 1 {
            stamp(
                stroke.points[0][0] * w as f32,
                stroke.points[0][1] * h as f32,
                &mut mask,
            );
        }
    }

    mask
}

fn inpaint_masked(rgba: &mut RgbaImage, mask: &[bool]) {
    let (w, h) = rgba.dimensions();
    let total = (w * h) as usize;
    let mut known = vec![false; total];
    let mut buf = vec![[0.0_f32; 4]; total];

    for y in 0..h {
        for x in 0..w {
            let idx = (y * w + x) as usize;
            let p = rgba.get_pixel(x, y).0;
            buf[idx] = [p[0] as f32, p[1] as f32, p[2] as f32, p[3] as f32];
            known[idx] = !mask[idx];
        }
    }

    // Phase 1: Inward onion-peel BFS initialization (Telea-style distance propagation)
    let mut queue = VecDeque::new();
    let mut queued = vec![false; total];
    let dirs: [(isize, isize); 8] = [
        (-1, 0), (1, 0), (0, -1), (0, 1),
        (-1, -1), (1, -1), (-1, 1), (1, 1),
    ];

    for y in 0..h {
        for x in 0..w {
            let idx = (y * w + x) as usize;
            if known[idx] {
                continue;
            }
            let touches_known = dirs.iter().any(|(dx, dy)| {
                let nx = x as isize + dx;
                let ny = y as isize + dy;
                nx >= 0 && ny >= 0 && nx < w as isize && ny < h as isize && known[ny as usize * w as usize + nx as usize]
            });
            if touches_known {
                queue.push_back((x, y));
                queued[idx] = true;
            }
        }
    }

    let mut masked_coords = Vec::new();
    for y in 0..h {
        for x in 0..w {
            if mask[(y * w + x) as usize] {
                masked_coords.push((x, y));
            }
        }
    }

    while let Some((x, y)) = queue.pop_front() {
        let idx = (y * w + x) as usize;
        if known[idx] {
            continue;
        }
        let mut sum = [0.0_f32; 4];
        let mut wsum = 0.0_f32;
        for (dx, dy) in dirs {
            let nx = x as isize + dx;
            let ny = y as isize + dy;
            if nx < 0 || ny < 0 || nx >= w as isize || ny >= h as isize {
                continue;
            }
            let nidx = ny as usize * w as usize + nx as usize;
            if known[nidx] {
                let weight = if dx == 0 || dy == 0 { 1.0 } else { 0.707 };
                for c in 0..4 {
                    sum[c] += buf[nidx][c] * weight;
                }
                wsum += weight;
            } else if !queued[nidx] {
                queued[nidx] = true;
                queue.push_back((nx as u32, ny as u32));
            }
        }
        if wsum > 0.0 {
            for c in 0..4 {
                buf[idx][c] = sum[c] / wsum;
            }
            known[idx] = true;
        }
    }

    // Phase 2: Iterative Laplace smoothing inside mask for seamless soft gradients
    let iterations = 18.min((masked_coords.len() / 200).max(8));
    for _ in 0..iterations {
        for &(x, y) in &masked_coords {
            let idx = (y * w + x) as usize;
            let mut sum = [0.0_f32; 4];
            let mut cnt = 0.0_f32;
            for (dx, dy) in [(-1isize, 0), (1, 0), (0, -1), (0, 1)] {
                let nx = x as isize + dx;
                let ny = y as isize + dy;
                if nx < 0 || ny < 0 || nx >= w as isize || ny >= h as isize {
                    continue;
                }
                let nidx = ny as usize * w as usize + nx as usize;
                for c in 0..4 {
                    sum[c] += buf[nidx][c];
                }
                cnt += 1.0;
            }
            if cnt > 0.0 {
                for c in 0..4 {
                    buf[idx][c] = sum[c] / cnt;
                }
            }
        }
    }

    for &(x, y) in &masked_coords {
        let idx = (y * w + x) as usize;
        rgba.put_pixel(
            x,
            y,
            Rgba([
                buf[idx][0].round().clamp(0.0, 255.0) as u8,
                buf[idx][1].round().clamp(0.0, 255.0) as u8,
                buf[idx][2].round().clamp(0.0, 255.0) as u8,
                buf[idx][3].round().clamp(0.0, 255.0) as u8,
            ]),
        );
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn inpaints_painted_blemish_toward_surrounding_sky() {
        let img = RgbaImage::from_fn(64, 64, |x, y| {
            if x >= 28 && x < 36 && y >= 28 && y < 36 {
                Rgba([255, 0, 0, 255]) // red spot to erase
            } else {
                Rgba([100, 160, 220, 255]) // blue sky
            }
        });
        let stroke = BrushStroke {
            points: vec![[0.5, 0.5]],
            radius: 0.1,
        };
        let cleaned = inpaint_brush_strokes(&DynamicImage::ImageRgba8(img), &[stroke]).to_rgba8();
        let center = cleaned.get_pixel(32, 32).0;
        assert!(center[2] > center[0], "erased spot should blend into surrounding blue sky");
    }
}
