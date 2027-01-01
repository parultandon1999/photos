//! Offline Live Photo (iPhone paired .mov) & Motion Photo (Android embedded MP4 in JPEG) detector.

use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MotionPhotoInfo {
    /// "live_paired" (sibling .mov), "embedded_mp4" (Android Motion Photo inside JPEG), or none.
    pub kind: String,
    pub video_path: Option<String>,
    pub offset: Option<u64>,
    pub length: Option<u64>,
}

/// Detect whether `path` is an iPhone Live Photo (paired .mov sibling) or an Android Motion Photo
/// (embedded MP4 container appended to a JPEG).
pub fn detect_motion_photo(path: &Path) -> Option<MotionPhotoInfo> {
    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();

    // 1. iPhone Live Photo: check sibling .mov / .MOV with matching stem
    if matches!(ext.as_str(), "heic" | "heif" | "hif" | "jpg" | "jpeg" | "jpe") {
        let stem = path.file_stem()?.to_string_lossy();
        if let Some(parent) = path.parent() {
            for candidate_ext in ["mov", "MOV", "mp4", "MP4"] {
                let sibling: PathBuf = parent.join(format!("{stem}.{candidate_ext}"));
                if sibling.exists() && sibling.is_file() {
                    if let Ok(meta) = fs::metadata(&sibling) {
                        if meta.len() > 1024 {
                            return Some(MotionPhotoInfo {
                                kind: "live_paired".to_string(),
                                video_path: Some(sibling.to_string_lossy().into_owned()),
                                offset: None,
                                length: Some(meta.len()),
                            });
                        }
                    }
                }
            }
        }
    }

    // 2. Android / Google Pixel / Samsung Motion Photo: scan JPEG for embedded MP4 `ftyp` box
    if matches!(ext.as_str(), "jpg" | "jpeg" | "jpe") {
        if let Ok(bytes) = fs::read(path) {
            if let Some(start) = find_embedded_mp4_start(&bytes) {
                let len = (bytes.len() - start) as u64;
                if len > 16 * 1024 {
                    return Some(MotionPhotoInfo {
                        kind: "embedded_mp4".to_string(),
                        video_path: None,
                        offset: Some(start as u64),
                        length: Some(len),
                    });
                }
            }
        }
    }

    None
}

/// Read the embedded MP4 video bytes from an Android Motion Photo JPEG.
pub fn extract_embedded_mp4_bytes(path: &Path) -> Result<Vec<u8>, String> {
    let bytes = fs::read(path).map_err(|e| format!("Failed to read motion photo: {e}"))?;
    let start = find_embedded_mp4_start(&bytes)
        .ok_or_else(|| "No embedded motion video found in this file.".to_string())?;
    Ok(bytes[start..].to_vec())
}

fn find_embedded_mp4_start(data: &[u8]) -> Option<usize> {
    if data.len() < 32 {
        return None;
    }
    // Search after the first 2KB (past JPEG SOI/EXIF headers) for an MP4 `ftyp` atom (`....ftyp`)
    let needle = b"ftyp";
    let start_scan = 2048.min(data.len());
    let mut i = start_scan;
    while i + 8 < data.len() {
        if let Some(rel) = data[i..].windows(4).position(|w| w == needle) {
            let ftyp_pos = i + rel;
            if ftyp_pos >= 4 {
                let box_size = u32::from_be_bytes([
                    data[ftyp_pos - 4],
                    data[ftyp_pos - 3],
                    data[ftyp_pos - 2],
                    data[ftyp_pos - 1],
                ]) as usize;
                let brand_ok = ftyp_pos + 8 <= data.len()
                    && matches!(
                        &data[ftyp_pos + 4..ftyp_pos + 8],
                        b"isom" | b"mp41" | b"mp42" | b"M4V " | b"qt  " | b"avc1"
                    );
                if brand_ok && (16..=64).contains(&box_size) {
                    return Some(ftyp_pos - 4);
                }
            }
            i = ftyp_pos + 4;
        } else {
            break;
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_embedded_mp4_inside_synthetic_motion_jpeg() {
        let mut fake = vec![0xFFu8; 4096];
        // Append minimal MP4 ftyp header (size 24, `ftyp`, brand `isom`) + dummy payload
        fake.extend_from_slice(&24u32.to_be_bytes());
        fake.extend_from_slice(b"ftypisom");
        fake.extend_from_slice(&vec![0u8; 20480]);
        let start = find_embedded_mp4_start(&fake);
        assert_eq!(start, Some(4096));
    }
}
