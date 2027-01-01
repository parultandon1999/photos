use crate::image_engine::bg_remove::BgRemoveOptions;
use image::imageops::FilterType;
use image::{DynamicImage, GrayImage, Rgba, RgbaImage};
use ort::environment::Environment;
use ort::session::Session;
use ort::value::Tensor;
use serde::{Deserialize, Serialize};
use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};
use tauri::{AppHandle, Emitter};
use ureq::tls::{RootCerts, TlsConfig, TlsProvider};
use ureq::Agent;

pub const RMBG_QUANTIZED_URL: &str =
    "https://huggingface.co/briaai/RMBG-1.4/resolve/main/onnx/model_quantized.onnx";
pub const RMBG_FULL_URL: &str =
    "https://huggingface.co/briaai/RMBG-1.4/resolve/main/onnx/model.onnx";

const MODEL_INPUT_SIZE: u32 = 1024;
const DEFAULT_MODEL_FILENAME: &str = "rmbg-1.4-quantized.onnx";
const ALT_MODEL_FILENAMES: &[&str] = &["rmbg-1.4-quantized.onnx", "rmbg-1.4.onnx", "u2net.onnx"];

static ORT_ENV: OnceLock<Result<Environment, String>> = OnceLock::new();
static CACHED_SESSION: OnceLock<Mutex<Option<(PathBuf, Session)>>> = OnceLock::new();

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BgModelStatus {
    pub installed: bool,
    pub model_name: Option<String>,
    pub model_path: Option<String>,
    pub size_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BgModelDownloadProgress {
    pub downloaded: u64,
    pub total: u64,
    pub percent: u8,
}

pub fn models_dir(app_data_dir: &Path) -> PathBuf {
    app_data_dir.join("models")
}

pub fn find_installed_model(app_data_dir: &Path) -> Option<PathBuf> {
    let dir = models_dir(app_data_dir);
    for name in ALT_MODEL_FILENAMES {
        let p = dir.join(name);
        if p.exists() && p.is_file() {
            return Some(p);
        }
    }
    None
}

pub fn get_model_status(app_data_dir: &Path) -> BgModelStatus {
    if let Some(path) = find_installed_model(app_data_dir) {
        let size_bytes = fs::metadata(&path).map(|m| m.len()).unwrap_or(0);
        let model_name = path.file_name().map(|s| s.to_string_lossy().into_owned());
        BgModelStatus {
            installed: true,
            model_name,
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

pub fn delete_model(app_data_dir: &Path) -> Result<(), String> {
    // Drop cached session first so Windows releases the file handle
    if let Some(mtx) = CACHED_SESSION.get() {
        if let Ok(mut guard) = mtx.lock() {
            *guard = None;
        }
    }
    let dir = models_dir(app_data_dir);
    for name in ALT_MODEL_FILENAMES {
        let p = dir.join(name);
        if p.exists() {
            fs::remove_file(&p).map_err(|e| format!("Failed to delete model: {e}"))?;
        }
    }
    Ok(())
}

pub fn import_local_model(app_data_dir: &Path, source_path: &Path) -> Result<BgModelStatus, String> {
    if !source_path.exists() || !source_path.is_file() {
        return Err("Selected ONNX model file does not exist.".to_string());
    }
    let dir = models_dir(app_data_dir);
    fs::create_dir_all(&dir).map_err(|e| format!("Failed to create models folder: {e}"))?;
    let dest = dir.join("rmbg-1.4.onnx");
    fs::copy(source_path, &dest).map_err(|e| format!("Failed to copy model file: {e}"))?;
    if let Some(mtx) = CACHED_SESSION.get() {
        if let Ok(mut guard) = mtx.lock() {
            *guard = None;
        }
    }
    Ok(get_model_status(app_data_dir))
}

/// Download the official BRIA RMBG-1.4 quantized ONNX model (~42 MB) with live progress events.
pub fn download_rmbg_model(app: &AppHandle, app_data_dir: &Path, full_precision: bool) -> Result<BgModelStatus, String> {
    let dir = models_dir(app_data_dir);
    fs::create_dir_all(&dir).map_err(|e| format!("Failed to create models folder: {e}"))?;

    let (url, filename) = if full_precision {
        (RMBG_FULL_URL, "rmbg-1.4.onnx")
    } else {
        (RMBG_QUANTIZED_URL, DEFAULT_MODEL_FILENAME)
    };

    let dest = dir.join(filename);
    let tmp = dir.join(format!("{filename}.part"));

    let agent = build_http_agent();
    let response = agent
        .get(url)
        .call()
        .map_err(|e| format!("Failed to connect to HuggingFace model host: {e}"))?;

    let total: u64 = response
        .headers()
        .get("content-length")
        .and_then(|v| v.to_str().ok())
        .and_then(|s| s.parse::<u64>().ok())
        .unwrap_or(if full_precision { 176_153_355 } else { 44_403_226 });

    let mut reader = response.into_body().into_reader();
    let mut out = File::create(&tmp).map_err(|e| format!("Failed to create temp model file: {e}"))?;

    let mut buf = vec![0u8; 128 * 1024];
    let mut downloaded = 0u64;
    let mut last_pct = 255u8;

    loop {
        let n = reader
            .read(&mut buf)
            .map_err(|e| {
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
                "ai:model-progress",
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

    // Clear old session before replacing model file
    if let Some(mtx) = CACHED_SESSION.get() {
        if let Ok(mut guard) = mtx.lock() {
            *guard = None;
        }
    }
    fs::rename(&tmp, &dest).map_err(|e| {
        let _ = fs::remove_file(&tmp);
        format!("Failed to finalize model file: {e}")
    })?;

    Ok(get_model_status(app_data_dir))
}

fn build_http_agent() -> Agent {
    let tls = TlsConfig::builder()
        .provider(TlsProvider::NativeTls)
        .root_certs(RootCerts::PlatformVerifier)
        .build();
    Agent::config_builder().tls_config(tls).build().into()
}

/// Locate the dynamically loaded `onnxruntime.dll` across installed, dev, and env-var paths.
pub fn locate_onnxruntime_dll() -> Option<PathBuf> {
    if let Ok(explicit) = std::env::var("ORT_DYLIB_PATH") {
        let p = PathBuf::from(explicit.trim());
        if p.exists() && p.is_file() {
            return Some(p);
        }
    }
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            let candidates = [
                dir.join("ai").join("onnxruntime.dll"),
                dir.join("onnxruntime.dll"),
                // Dev builds (`src-tauri/target/debug` or `src-tauri/target/release`)
                dir.join("..").join("..").join("runtime").join("ai").join("onnxruntime.dll"),
            ];
            for c in candidates {
                if c.exists() && c.is_file() {
                    return Some(c);
                }
            }
        }
    }
    None
}

/// Lazily initialize the single shared ONNX Runtime environment on first AI use.
pub fn get_or_init_env() -> Result<&'static Environment, String> {
    let res = ORT_ENV.get_or_init(|| {
        let dll_path = locate_onnxruntime_dll().ok_or_else(|| {
            "ONNX Runtime library (ai\\onnxruntime.dll) was not found. Reinstall Photos to restore AI features.".to_string()
        })?;
        ort::init_from(&dll_path)
            .map_err(|e| format!("Failed to load ONNX Runtime from '{}': {e}", dll_path.display()))?
            .build()
            .map_err(|e| format!("ONNX Runtime initialization failed: {e}"))
    });
    res.as_ref().map_err(|e| e.clone())
}

/// Run real offline RMBG-1.4 neural segmentation on `img` and composite according to `opts`.
pub fn remove_background_onnx(
    img: &DynamicImage,
    model_path: &Path,
    opts: &BgRemoveOptions,
) -> Result<DynamicImage, String> {
    let orig_w = img.width();
    let orig_h = img.height();

    // 1. Preprocess to 1024x1024 NCHW float32 normalized to [-0.5, 0.5] (RMBG-1.4 spec)
    let resized = img
        .resize_exact(MODEL_INPUT_SIZE, MODEL_INPUT_SIZE, FilterType::CatmullRom)
        .to_rgb8();

    let plane = (MODEL_INPUT_SIZE * MODEL_INPUT_SIZE) as usize;
    let mut input_data = vec![0.0_f32; 3 * plane];
    for (idx, px) in resized.pixels().enumerate() {
        input_data[idx] = (px[0] as f32 / 255.0) - 0.5;
        input_data[plane + idx] = (px[1] as f32 / 255.0) - 0.5;
        input_data[2 * plane + idx] = (px[2] as f32 / 255.0) - 0.5;
    }

    let env = get_or_init_env()?;
    let cache = CACHED_SESSION.get_or_init(|| Mutex::new(None));
    let mut guard = cache.lock().map_err(|_| "ONNX session lock poisoned".to_string())?;

    let needs_load = guard
        .as_ref()
        .map(|(loaded_path, _)| loaded_path != model_path)
        .unwrap_or(true);
    if needs_load {
        let threads = std::thread::available_parallelism()
            .map(|n| n.get().clamp(1, 8))
            .unwrap_or(4);
        let session = Session::builder(env)
            .map_err(|e| format!("ONNX SessionBuilder failed: {e}"))?
            .with_intra_threads(threads)
            .map_err(|e| format!("ONNX thread config failed: {e}"))?
            .commit_from_file(model_path)
            .map_err(|e| format!("Failed to load ONNX model '{}': {e}", model_path.display()))?;
        *guard = Some((model_path.to_path_buf(), session));
    }

    let session = &mut guard.as_mut().unwrap().1;
    let input_tensor = Tensor::from_array((
        [1usize, 3, MODEL_INPUT_SIZE as usize, MODEL_INPUT_SIZE as usize],
        input_data,
    ))
    .map_err(|e| format!("Failed to create input tensor: {e}"))?;

    let outputs = session
        .run(ort::inputs![input_tensor])
        .map_err(|e| format!("ONNX inference failed: {e}"))?;

    let (shape, raw_mask) = outputs[0]
        .try_extract_tensor::<f32>()
        .map_err(|e| format!("Failed to read output mask tensor: {e}"))?;

    // Output shape is [1, 1, H, W] (1024x1024)
    let dims: Vec<i64> = shape.iter().copied().collect();
    let (mh, mw) = if dims.len() == 4 {
        (dims[2] as u32, dims[3] as u32)
    } else if dims.len() == 3 {
        (dims[1] as u32, dims[2] as u32)
    } else {
        (MODEL_INPUT_SIZE, MODEL_INPUT_SIZE)
    };

    if raw_mask.len() < (mw * mh) as usize {
        return Err("Unexpected ONNX mask output size.".to_string());
    }

    // Min-max normalize mask safely to [0..255]
    let mut min_v = f32::MAX;
    let mut max_v = f32::MIN;
    for &v in &raw_mask[..(mw * mh) as usize] {
        if v < min_v { min_v = v; }
        if v > max_v { max_v = v; }
    }
    let span = (max_v - min_v).max(1e-6);

    let mut mask_gray = GrayImage::new(mw, mh);
    for y in 0..mh {
        for x in 0..mw {
            let v = (raw_mask[(y * mw + x) as usize] - min_v) / span;
            mask_gray.put_pixel(x, y, image::Luma([(v.clamp(0.0, 1.0) * 255.0).round() as u8]));
        }
    }

    // Resize matte back to full original dimensions cleanly
    let mut full_mask = image::imageops::resize(&mask_gray, orig_w, orig_h, FilterType::Triangle);

    // Optional soft feathering
    if opts.feather > 0 {
        let sigma = (opts.feather.min(10) as f32) * 0.45;
        full_mask = image::imageops::blur(&full_mask, sigma);
    }

    let fg_rgba = img.to_rgba8();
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

    let mut out = RgbaImage::new(orig_w, orig_h);
    for y in 0..orig_h {
        for x in 0..orig_w {
            let a = full_mask.get_pixel(x, y).0[0] as f32 / 255.0;
            let fg = fg_rgba.get_pixel(x, y).0;
            if let Some(ref bg_img) = blurred_bg {
                let bg = bg_img.get_pixel(x, y).0;
                out.put_pixel(
                    x,
                    y,
                    Rgba([blend(fg[0], bg[0], a), blend(fg[1], bg[1], a), blend(fg[2], bg[2], a), 255]),
                );
            } else if let Some(bg) = solid_bg {
                out.put_pixel(
                    x,
                    y,
                    Rgba([blend(fg[0], bg[0], a), blend(fg[1], bg[1], a), blend(fg[2], bg[2], a), 255]),
                );
            } else {
                out.put_pixel(x, y, Rgba([fg[0], fg[1], fg[2], (a * 255.0).round() as u8]));
            }
        }
    }

    Ok(DynamicImage::ImageRgba8(out))
}

#[inline]
fn blend(fg: u8, bg: u8, alpha: f32) -> u8 {
    ((fg as f32 * alpha) + (bg as f32 * (1.0 - alpha))).round().clamp(0.0, 255.0) as u8
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    #[test]
    fn model_status_reports_missing_and_present_model() {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let dir = std::env::temp_dir().join(format!("photos_onnx_test_{nanos}"));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();

        let status = get_model_status(&dir);
        assert!(!status.installed);
        assert_eq!(status.size_bytes, 0);
        assert!(status.model_name.is_none());

        let mdir = models_dir(&dir);
        fs::create_dir_all(&mdir).unwrap();
        let fake = mdir.join("rmbg-1.4-quantized.onnx");
        fs::write(&fake, vec![1u8; 64]).unwrap();

        let status2 = get_model_status(&dir);
        assert!(status2.installed);
        assert_eq!(status2.size_bytes, 64);
        assert_eq!(status2.model_name.as_deref(), Some("rmbg-1.4-quantized.onnx"));

        delete_model(&dir).unwrap();
        assert!(!get_model_status(&dir).installed);

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    #[ignore = "live network check against HuggingFace"]
    fn live_https_head_to_huggingface_works() {
        let agent = build_http_agent();
        let resp = agent
            .head(RMBG_QUANTIZED_URL)
            .call()
            .expect("HTTPS HEAD with NativeTls should succeed");
        assert!(resp.status().is_success());
    }
}
