use crate::image_engine::decoder::{apply_exif_orientation, DecoderRegistry};
use crate::image_engine::formats::detect_format;
use crate::metadata::extract_exif;
use serde::{Deserialize, Serialize};
use std::path::Path;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OcrResult {
    pub text: String,
    pub lines: Vec<String>,
    pub language: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FaceBox {
    pub x: f32,
    pub y: f32,
    pub width: f32,
    pub height: f32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FaceDetectionResult {
    pub count: usize,
    pub boxes: Vec<FaceBox>,
}

#[cfg(target_os = "windows")]
fn load_software_bitmap(
    path: &Path,
    max_dim: u32,
) -> Result<(windows::Graphics::Imaging::SoftwareBitmap, u32, u32), String> {
    use windows::Graphics::Imaging::{BitmapPixelFormat, SoftwareBitmap};
    use windows::Storage::Streams::DataWriter;

    let detected = detect_format(path).map_err(|e| format!("Format detect failed: {e}"))?;
    let orientation = extract_exif(path).and_then(|e| e.orientation);
    let img = DecoderRegistry::default()
        .decode(path, &detected, Some(max_dim))
        .map_err(|e| e.to_string())?;
    let oriented = apply_exif_orientation(img, orientation);
    let resized = if oriented.width() > max_dim || oriented.height() > max_dim {
        oriented.resize(max_dim, max_dim, image::imageops::FilterType::Triangle)
    } else {
        oriented
    };

    let mut rgba = resized.to_rgba8();
    let (w, h) = rgba.dimensions();
    // Convert RGBA -> BGRA8 (Windows SoftwareBitmap preferred format)
    for px in rgba.as_mut().chunks_exact_mut(4) {
        px.swap(0, 2);
    }

    let writer = DataWriter::new().map_err(|e| format!("DataWriter init failed: {e}"))?;
    writer
        .WriteBytes(rgba.as_raw())
        .map_err(|e| format!("DataWriter write failed: {e}"))?;
    let ibuf = writer
        .DetachBuffer()
        .map_err(|e| format!("DataWriter detach failed: {e}"))?;

    let bitmap = SoftwareBitmap::CreateCopyFromBuffer(&ibuf, BitmapPixelFormat::Bgra8, w as i32, h as i32)
        .map_err(|e| format!("SoftwareBitmap create failed: {e}"))?;
    Ok((bitmap, w, h))
}

/// Offline OCR powered by Windows' built-in `Windows.Media.Ocr.OcrEngine` (zero cloud, zero download).
#[cfg(target_os = "windows")]
pub fn extract_text_from_image(path: &Path) -> Result<OcrResult, String> {
    use windows::Media::Ocr::OcrEngine;
    use windows::Win32::System::Com::{CoInitializeEx, COINIT_MULTITHREADED};

    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
    }

    let (bitmap, _w, _h) = load_software_bitmap(path, 2400)?;
    let engine = OcrEngine::TryCreateFromUserProfileLanguages()
        .map_err(|e| format!("Windows OCR engine unavailable for current language pack: {e}"))?;

    let language = engine
        .RecognizerLanguage()
        .and_then(|l| l.LanguageTag())
        .map(|s| s.to_string())
        .unwrap_or_else(|_| "system".to_string());

    let result = engine
        .RecognizeAsync(&bitmap)
        .map_err(|e| format!("OCR start failed: {e}"))?
        .join()
        .map_err(|e| format!("OCR recognition failed: {e}"))?;

    let ocr_lines = result
        .Lines()
        .map_err(|e| format!("Failed reading OCR lines: {e}"))?;
    let mut lines = Vec::new();
    for line in ocr_lines {
        if let Ok(t) = line.Text() {
            lines.push(t.to_string());
        }
    }
    let full_text = lines.join("\n");

    Ok(OcrResult {
        text: full_text,
        lines,
        language,
    })
}

#[cfg(not(target_os = "windows"))]
pub fn extract_text_from_image(_path: &Path) -> Result<OcrResult, String> {
    Err("Local offline OCR uses Windows.Media.Ocr and is only available on Windows.".to_string())
}

/// Offline face detection powered by Windows' built-in `Windows.Media.FaceAnalysis.FaceDetector`.
/// Detects presence, count, and normalized bounding boxes locally with zero cloud calls.
#[cfg(target_os = "windows")]
pub fn detect_faces_in_image(path: &Path) -> Result<FaceDetectionResult, String> {
    use windows::Graphics::Imaging::{BitmapPixelFormat, SoftwareBitmap};
    use windows::Media::FaceAnalysis::FaceDetector;
    use windows::Win32::System::Com::{CoInitializeEx, COINIT_MULTITHREADED};

    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
    }

    if !FaceDetector::IsSupported().unwrap_or(false) {
        return Err("Windows FaceDetector is not supported on this system.".to_string());
    }

    let (bgra_bmp, w, h) = load_software_bitmap(path, 1280)?;
    let gray_bmp = SoftwareBitmap::Convert(&bgra_bmp, BitmapPixelFormat::Gray8)
        .map_err(|e| format!("Grayscale conversion failed: {e}"))?;

    let detector = FaceDetector::CreateAsync()
        .map_err(|e| format!("FaceDetector init failed: {e}"))?
        .join()
        .map_err(|e| format!("FaceDetector create failed: {e}"))?;

    let faces = detector
        .DetectFacesAsync(&gray_bmp)
        .map_err(|e| format!("Face detection start failed: {e}"))?
        .join()
        .map_err(|e| format!("Face detection failed: {e}"))?;

    let fw = w.max(1) as f32;
    let fh = h.max(1) as f32;
    let mut boxes = Vec::new();
    for face in faces {
        if let Ok(b) = face.FaceBox() {
            boxes.push(FaceBox {
                x: b.X as f32 / fw,
                y: b.Y as f32 / fh,
                width: b.Width as f32 / fw,
                height: b.Height as f32 / fh,
            });
        }
    }

    Ok(FaceDetectionResult {
        count: boxes.len(),
        boxes,
    })
}

#[cfg(not(target_os = "windows"))]
pub fn detect_faces_in_image(_path: &Path) -> Result<FaceDetectionResult, String> {
    Err("Local face detection uses Windows.Media.FaceAnalysis and is only available on Windows.".to_string())
}
