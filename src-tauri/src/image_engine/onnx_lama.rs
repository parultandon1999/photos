//! Offline ONNX Neural Object Eraser (LaMa) via our bundled `ort` runtime.
//! Model is downloaded on demand to `app_data_dir()/models/lama.onnx` (keeps installer lean).

use crate::image_engine::inpaint::BrushStroke;
use crate::image_engine::onnx_bg::{models_dir, BgModelDownloadProgress, BgModelStatus};
use image::imageops::FilterType;
use image::{DynamicImage, GrayImage, Luma, Rgb, RgbImage, Rgba, RgbaImage};
use ort::environment::Environment;
use ort::session::Session;
use ort::value::Tensor;
use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};
use tauri::{AppHandle, Emitter};
use ureq::tls::{RootCerts, TlsConfig, TlsProvider};
use ureq::Agent;

pub const LAMA_ONNX_URL: &str =
    "https://huggingface.co/Carve/LaMa-ONNX/resolve/main/lama_fp32.onnx";

const LAMA_MODEL_FILENAME: &str = "lama.onnx";
const LAMA_INPUT_SIZE: u32 = 512;

static LAMA_ENV: OnceLock<Result<Environment, String>> = OnceLock::new();
static LAMA_SESSION: OnceLock<Mutex<Option<(PathBuf, Session)>>> = OnceLock::new();

pub fn find_installed_lama(app_data_dir: &Path) -> Option<PathBuf> {
    let p = models_dir(app_data_dir).join(LAMA_MODEL_FILENAME);
    if p.exists() && p.is_file() {
        Some(p)
    } else {
        None
    }
}

pub fn get_lama_status(app_data_dir: &Path) -> BgModelStatus {
    if let Some(path) = find_installed_lama(app_data_dir) {
        let size_bytes = fs::metadata(&path).map(|m| m.len()).unwrap_or(0);
        BgModelStatus {
            installed: true,
            model_name: Some(LAMA_MODEL_FILENAME.to_string()),
            model_path: Some(path.to_string_lossy().into_owned()),
            size_bytes,
        }
    } else {
        BgModelStatus {
            installed: false,
            model_name: None,
            model_path: None,
            size_bytes: 0,
        }
    }
}

pub fn delete_lama_model(app_data_dir: &Path) -> Result<(), String> {
    if let Some(mtx) = LAMA_SESSION.get() {
        if let Ok(mut guard) = mtx.lock() {
            *guard = None;
        }
    }
    let p = models_dir(app_data_dir).join(LAMA_MODEL_FILENAME);
    if p.exists() {
        fs::remove_file(&p).map_err(|e| format!("Failed to delete LaMa model: {e}"))?;
    }
    Ok(())
}

pub fn import_local_lama(app_data_dir: &Path, source_path: &Path) -> Result<BgModelStatus, String> {
    if !source_path.exists() || !source_path.is_file() {
        return Err("Selected ONNX model file does not exist.".to_string());
    }
    let dir = models_dir(app_data_dir);
    fs::create_dir_all(&dir).map_err(|e| format!("Failed to create models folder: {e}"))?;
    let dest = dir.join(LAMA_MODEL_FILENAME);
    fs::copy(source_path, &dest).map_err(|e| format!("Failed to copy model file: {e}"))?;
    if let Some(mtx) = LAMA_SESSION.get() {
        if let Ok(mut guard) = mtx.lock() {
            *guard = None;
        }
    }
    Ok(get_lama_status(app_data_dir))
}

pub fn download_lama_model(app: &AppHandle, app_data_dir: &Path) -> Result<BgModelStatus, String> {
    let dir = models_dir(app_data_dir);
    fs::create_dir_all(&dir).map_err(|e| format!("Failed to create models folder: {e}"))?;

    let dest = dir.join(LAMA_MODEL_FILENAME);
    let tmp = dir.join(format!("{LAMA_MODEL_FILENAME}.part"));

    let tls = TlsConfig::builder()
        .provider(TlsProvider::NativeTls)
        .root_certs(RootCerts::PlatformVerifier)
        .build();
    let agent: Agent = Agent::config_builder().tls_config(tls).build().into();

    let response = agent
        .get(LAMA_ONNX_URL)
        .call()
        .map_err(|e| format!("Failed to connect to HuggingFace model host: {e}"))?;

    let total: u64 = response
        .headers()
        .get("content-length")
        .and_then(|v| v.to_str().ok())
        .and_then(|s| s.parse::<u64>().ok())
        .unwrap_or(208_044_816);

    let mut reader = response.into_body().into_reader();
    let mut out = File::create(&tmp).map_err(|e| format!("Failed to create temp model file: {e}"))?;

    let mut buf = vec![0u8; 128 * 1024];
    let mut downloaded = 0u64;
    let mut last_pct = 255u8;

    loop {
        let n = reader.read(&mut buf).map_err(|e| {
            let _ = fs::remove_file(&tmp);
            format!("Download interrupted: {e}")
        })?;
        if n == 0 {
            break;
        }
        out.write_all(&buf[..n]).map_err(|e| {
            let _ = fs::remove_file(&tmp);
            format!("Disk write failed: {e}")
        })?;
        downloaded += n as u64;
        let pct = if total > 0 {
            ((downloaded as f64 / total as f64) * 100.0).round().clamp(0.0, 100.0) as u8
        } else {
            0
        };
        if pct != last_pct {
            last_pct = pct;
            let _ = app.emit(
                "ai:lama-progress",
                BgModelDownloadProgress {
                    downloaded,
                    total,
                    percent: pct,
                },
            );
        }
    }

    out.flush().ok();
    drop(out);

    if let Some(mtx) = LAMA_SESSION.get() {
        if let Ok(mut guard) = mtx.lock() {
            *guard = None;
        }
    }
    fs::rename(&tmp, &dest).map_err(|e| {
        let _ = fs::remove_file(&tmp);
        format!("Failed to finalize LaMa model file: {e}")
    })?;

    Ok(get_lama_status(app_data_dir))
}

fn get_or_init_env() -> Result<&'static Environment, String> {
    let res = LAMA_ENV.get_or_init(|| {
        ort::init()
            .build()
            .map_err(|e| format!("ONNX Runtime initialization failed: {e}"))
    });
    res.as_ref().map_err(|e| e.clone())
}

/// Rasterize normalized `BrushStroke`s onto a grayscale mask image (`255` = erase, `0` = keep).
fn rasterize_mask(width: u32, height: u32, strokes: &[BrushStroke]) -> GrayImage {
    let mut mask = GrayImage::new(width, height);
    let wf = width as f32;
    let hf = height as f32;
    for stroke in strokes {
        let r = (stroke.radius.max(0.002) * wf.max(hf)).ceil() as i32;
        let r2 = r * r;
        let pts = &stroke.points;
        for i in 0..pts.len() {
            let (ax, ay) = (pts[i][0] * wf, pts[i][1] * hf);
            let (bx, by) = if i + 1 < pts.len() {
                (pts[i + 1][0] * wf, pts[i + 1][1] * hf)
            } else {
                (ax, ay)
            };
            let steps = (((bx - ax).hypot(by - ay) / (r.max(1) as f32 * 0.4)).ceil() as usize).max(1);
            for s in 0..=steps {
                let t = s as f32 / steps as f32;
                let cx = (ax + (bx - ax) * t).round() as i32;
                let cy = (ay + (by - ay) * t).round() as i32;
                for dy in -r..=r {
                    let py = cy + dy;
                    if py < 0 || py >= height as i32 {
                        continue;
                    }
                    for dx in -r..=r {
                        if dx * dx + dy * dy > r2 {
                            continue;
                        }
                        let px = cx + dx;
                        if px < 0 || px >= width as i32 {
                            continue;
                        }
                        mask.put_pixel(px as u32, py as u32, Luma([255]));
                    }
                }
            }
        }
    }
    mask
}

/// Run real offline LaMa neural inpainting on the painted brush region, compositing only
/// inside the softly feathered mask back onto the original full-resolution image.
pub fn inpaint_with_lama_onnx(
    img: &DynamicImage,
    strokes: &[BrushStroke],
    model_path: &Path,
) -> Result<DynamicImage, String> {
    if strokes.is_empty() {
        return Ok(img.clone());
    }

    let orig_w = img.width();
    let orig_h = img.height();

    // 1. Build full-res mask and 512x512 inputs
    let full_mask = rasterize_mask(orig_w, orig_h, strokes);
    let mask_512 = image::imageops::resize(&full_mask, LAMA_INPUT_SIZE, LAMA_INPUT_SIZE, FilterType::Nearest);
    let rgb_512 = img
        .resize_exact(LAMA_INPUT_SIZE, LAMA_INPUT_SIZE, FilterType::CatmullRom)
        .to_rgb8();

    let plane = (LAMA_INPUT_SIZE * LAMA_INPUT_SIZE) as usize;
    let mut img_data = vec![0.0_f32; 3 * plane];
    let mut mask_data = vec![0.0_f32; plane];
    for (idx, px) in rgb_512.pixels().enumerate() {
        img_data[idx] = px[0] as f32 / 255.0;
        img_data[plane + idx] = px[1] as f32 / 255.0;
        img_data[2 * plane + idx] = px[2] as f32 / 255.0;
    }
    for (idx, px) in mask_512.pixels().enumerate() {
        mask_data[idx] = if px.0[0] > 127 { 1.0 } else { 0.0 };
    }

    let env = get_or_init_env()?;
    let cache = LAMA_SESSION.get_or_init(|| Mutex::new(None));
    let mut guard = cache.lock().map_err(|_| "LaMa session lock poisoned".to_string())?;

    let needs_load = guard
        .as_ref()
        .map(|(p, _)| p != model_path)
        .unwrap_or(true);
    if needs_load {
        let threads = std::thread::available_parallelism()
            .map(|n| n.get().clamp(1, 8))
            .unwrap_or(4);
        let session = Session::builder(env)
            .map_err(|e| format!("LaMa SessionBuilder failed: {e}"))?
            .with_intra_threads(threads)
            .map_err(|e| format!("LaMa thread config failed: {e}"))?
            .commit_from_file(model_path)
            .map_err(|e| format!("Failed to load LaMa model '{}': {e}", model_path.display()))?;
        *guard = Some((model_path.to_path_buf(), session));
    }

    let session = &mut guard.as_mut().unwrap().1;
    let img_tensor = Tensor::from_array((
        [1usize, 3, LAMA_INPUT_SIZE as usize, LAMA_INPUT_SIZE as usize],
        img_data,
    ))
    .map_err(|e| format!("Failed to create image tensor: {e}"))?;
    let mask_tensor = Tensor::from_array((
        [1usize, 1, LAMA_INPUT_SIZE as usize, LAMA_INPUT_SIZE as usize],
        mask_data,
    ))
    .map_err(|e| format!("Failed to create mask tensor: {e}"))?;

    let outputs = session
        .run(ort::inputs!["image" => img_tensor, "mask" => mask_tensor])
        .map_err(|e| format!("LaMa inference failed: {e}"))?;

    let (_shape, out_data) = outputs[0]
        .try_extract_tensor::<f32>()
        .map_err(|e| format!("Failed to read LaMa output tensor: {e}"))?;

    if out_data.len() < 3 * plane {
        return Err("Unexpected LaMa output tensor size.".to_string());
    }

    // Carve/LaMa-ONNX outputs values in [0..255] float range (handle [0..1] safely too)
    let mut max_val = 0.0_f32;
    for &v in out_data.iter().take(4096) {
        if v > max_val {
            max_val = v;
        }
    }
    let scale = if max_val <= 1.5 { 255.0 } else { 1.0 };

    let mut filled_512 = RgbImage::new(LAMA_INPUT_SIZE, LAMA_INPUT_SIZE);
    for y in 0..LAMA_INPUT_SIZE {
        for x in 0..LAMA_INPUT_SIZE {
            let idx = (y * LAMA_INPUT_SIZE + x) as usize;
            let r = (out_data[idx] * scale).round().clamp(0.0, 255.0) as u8;
            let g = (out_data[plane + idx] * scale).round().clamp(0.0, 255.0) as u8;
            let b = (out_data[2 * plane + idx] * scale).round().clamp(0.0, 255.0) as u8;
            filled_512.put_pixel(x, y, Rgb([r, g, b]));
        }
    }

    let filled_full =
        image::imageops::resize(&filled_512, orig_w, orig_h, FilterType::CatmullRom);
    let soft_mask = image::imageops::blur(&full_mask, 2.2);

    let orig_rgba = img.to_rgba8();
    let mut out = RgbaImage::new(orig_w, orig_h);
    for y in 0..orig_h {
        for x in 0..orig_w {
            let a = soft_mask.get_pixel(x, y).0[0] as f32 / 255.0;
            let o = orig_rgba.get_pixel(x, y).0;
            if a <= 0.004 {
                out.put_pixel(x, y, Rgba(o));
            } else {
                let f = filled_full.get_pixel(x, y).0;
                out.put_pixel(
                    x,
                    y,
                    Rgba([
                        ((f[0] as f32 * a) + (o[0] as f32 * (1.0 - a))).round().clamp(0.0, 255.0) as u8,
                        ((f[1] as f32 * a) + (o[1] as f32 * (1.0 - a))).round().clamp(0.0, 255.0) as u8,
                        ((f[2] as f32 * a) + (o[2] as f32 * (1.0 - a))).round().clamp(0.0, 255.0) as u8,
                        o[3],
                    ]),
                );
            }
        }
    }

    Ok(DynamicImage::ImageRgba8(out))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    #[test]
    fn lama_status_reports_missing_and_present_model() {
        let nanos = SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_nanos();
        let dir = std::env::temp_dir().join(format!("photos_lama_test_{nanos}"));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        assert!(!get_lama_status(&dir).installed);

        let mdir = models_dir(&dir);
        fs::create_dir_all(&mdir).unwrap();
        fs::write(mdir.join(LAMA_MODEL_FILENAME), vec![2u8; 32]).unwrap();
        let s = get_lama_status(&dir);
        assert!(s.installed);
        assert_eq!(s.size_bytes, 32);
        delete_lama_model(&dir).unwrap();
        assert!(!get_lama_status(&dir).installed);
        let _ = fs::remove_dir_all(&dir);
    }
}
