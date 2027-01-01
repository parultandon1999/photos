//! Phase 3 — Background thumbnail generation, disk cache, and fast lookup.

use crate::image_engine::decoder::{apply_exif_orientation, DecodeError, DecoderRegistry};
use crate::image_engine::formats::detect_format;
use image::codecs::jpeg::JpegEncoder;
use image::codecs::png::{CompressionType, FilterType as PngFilter, PngEncoder};
use image::imageops::FilterType;
use image::ImageEncoder;
use sha2::{Digest, Sha256};
use std::fs;
use std::path::{Path, PathBuf};

const THUMB_MAX_DIM: u32 = 480;
const JPEG_QUALITY: u8 = 84;

pub fn compute_thumb_key(path: &str, size_bytes: i64, modified_at: Option<&str>) -> String {
    let mut hasher = Sha256::new();
    hasher.update(path.as_bytes());
    hasher.update(b"|");
    hasher.update(size_bytes.to_le_bytes());
    hasher.update(b"|");
    hasher.update(modified_at.unwrap_or("").as_bytes());
    let digest = hasher.finalize();
    let mut hex = String::with_capacity(32);
    for byte in &digest[..16] {
        use std::fmt::Write;
        let _ = write!(&mut hex, "{byte:02x}");
    }
    hex
}

pub fn thumb_cache_path(cache_root: &Path, thumb_key: &str, has_alpha: bool) -> PathBuf {
    let shard = &thumb_key[..2.min(thumb_key.len())];
    let ext = if has_alpha { "png" } else { "jpg" };
    cache_root.join(shard).join(format!("{thumb_key}.{ext}"))
}

/// Return cached thumbnail bytes + MIME type, generating and storing them on first access.
pub fn get_or_generate_thumbnail(
    cache_root: &Path,
    source_path: &Path,
    thumb_key: &str,
    orientation: Option<u32>,
    has_alpha: bool,
) -> Result<(Vec<u8>, &'static str), DecodeError> {
    let primary_path = thumb_cache_path(cache_root, thumb_key, has_alpha);
    let mime = if has_alpha { "image/png" } else { "image/jpeg" };

    if let Ok(bytes) = fs::read(&primary_path) {
        return Ok((bytes, mime));
    }

    // Fallback check in case previous run saved the alternate extension
    let alt_path = thumb_cache_path(cache_root, thumb_key, !has_alpha);
    if let Ok(bytes) = fs::read(&alt_path) {
        let alt_mime = if !has_alpha { "image/png" } else { "image/jpeg" };
        return Ok((bytes, alt_mime));
    }

    let detected = detect_format(source_path).map_err(|err| DecodeError::Io(err.to_string()))?;
    let img = if crate::image_engine::formats::is_video_format(detected.descriptor.id) {
        crate::services::video_thumb::extract_video_thumbnail(source_path, THUMB_MAX_DIM as i32)?
    } else {
        let registry = DecoderRegistry::default();
        registry.decode(source_path, &detected, Some(THUMB_MAX_DIM))?
    };
    let oriented = apply_exif_orientation(img, orientation);
    let thumb = if oriented.width() > THUMB_MAX_DIM || oriented.height() > THUMB_MAX_DIM {
        oriented.resize(THUMB_MAX_DIM, THUMB_MAX_DIM, FilterType::Triangle)
    } else {
        oriented
    };

    let actual_alpha = has_alpha || thumb.color().has_alpha();
    let final_path = thumb_cache_path(cache_root, thumb_key, actual_alpha);
    let final_mime = if actual_alpha { "image/png" } else { "image/jpeg" };

    let encoded = if actual_alpha {
        let rgba = thumb.to_rgba8();
        let (w, h) = rgba.dimensions();
        let mut buf = Vec::with_capacity(64 * 1024);
        PngEncoder::new_with_quality(&mut buf, CompressionType::Fast, PngFilter::Sub)
            .write_image(rgba.as_raw(), w, h, image::ExtendedColorType::Rgba8)
            .map_err(|err| DecodeError::CorruptData(format!("Thumb PNG encode failed: {err}")))?;
        buf
    } else {
        let rgb = thumb.to_rgb8();
        let (w, h) = rgb.dimensions();
        let mut buf = Vec::with_capacity(32 * 1024);
        JpegEncoder::new_with_quality(&mut buf, JPEG_QUALITY)
            .write_image(rgb.as_raw(), w, h, image::ExtendedColorType::Rgb8)
            .map_err(|err| DecodeError::CorruptData(format!("Thumb JPEG encode failed: {err}")))?;
        buf
    };

    if let Some(parent) = final_path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    let tmp_path = final_path.with_extension("tmp");
    if fs::write(&tmp_path, &encoded).is_ok() {
        let _ = fs::rename(&tmp_path, &final_path);
    }

    Ok((encoded, final_mime))
}

pub fn cache_size_bytes(cache_root: &Path) -> u64 {
    if !cache_root.exists() {
        return 0;
    }
    walkdir::WalkDir::new(cache_root)
        .into_iter()
        .filter_map(|e| e.ok())
        .filter(|e| e.file_type().is_file())
        .filter_map(|e| e.metadata().ok())
        .map(|m| m.len())
        .sum()
}

pub fn clear_cache(cache_root: &Path) -> Result<u64, String> {
    let freed = cache_size_bytes(cache_root);
    if cache_root.exists() {
        fs::remove_dir_all(cache_root)
            .map_err(|err| format!("Failed to clear thumbnail cache: {err}"))?;
    }
    fs::create_dir_all(cache_root)
        .map_err(|err| format!("Failed to recreate thumbnail cache dir: {err}"))?;
    Ok(freed)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn computes_deterministic_thumb_keys() {
        let k1 = compute_thumb_key("C:/Photos/img.jpg", 1234, Some("2027-01-01T00:00:00Z"));
        let k2 = compute_thumb_key("C:/Photos/img.jpg", 1234, Some("2027-01-01T00:00:00Z"));
        let k3 = compute_thumb_key("C:/Photos/img.jpg", 9999, Some("2027-01-01T00:00:00Z"));
        assert_eq!(k1.len(), 32);
        assert_eq!(k1, k2);
        assert_ne!(k1, k3);
    }
}
