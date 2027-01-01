use serde::{Deserialize, Serialize};
use std::fs::File;
use std::io::Read;
use std::path::Path;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum FormatId {
    Jpeg,
    Png,
    Gif,
    Webp,
    Bmp,
    Tiff,
    Qoi,
    Ico,
    Tga,
    Dds,
    Hdr,
    Exr,
    Pnm,
    Svg,
    // Recognized via magic bytes / extension, but require external codecs (honestly marked Planned)
    Avif,
    Heic,
    Heif,
    Jxl,
    Psd,
    Cur,
    Cr2,
    Cr3,
    Nef,
    Nrw,
    Arw,
    Dng,
    Raf,
    Orf,
    Rw2,
    Pef,
    Eps,
    Mp4,
    Mov,
    Mkv,
    Webm,
    Avi,
    Unknown,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum FormatCategory {
    Standard,
    Modern,
    Professional,
    Raw,
    Vector,
    Video,
    Unknown,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum SupportStatus {
    Supported,
    RequiresExternalCodec,
    Unsupported,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FormatDescriptor {
    pub id: FormatId,
    pub label: String,
    pub mime_type: String,
    pub extensions: Vec<String>,
    pub category: FormatCategory,
    pub status: SupportStatus,
    pub note: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DetectedFormat {
    pub descriptor: FormatDescriptor,
    pub detected_by: String,
    pub file_extension: String,
    pub extension_mismatch: bool,
}

pub fn format_catalog() -> Vec<FormatDescriptor> {
    vec![
        // Standard — pure Rust decoded
        desc(FormatId::Jpeg, "JPEG", "image/jpeg", &["jpg", "jpeg", "jpe"], FormatCategory::Standard, SupportStatus::Supported, "Pure-Rust decoder via image-rs"),
        desc(FormatId::Png, "PNG / APNG", "image/png", &["png", "apng"], FormatCategory::Standard, SupportStatus::Supported, "Pure-Rust decoder (static frame for APNG)"),
        desc(FormatId::Bmp, "BMP", "image/bmp", &["bmp", "dib"], FormatCategory::Standard, SupportStatus::Supported, "Pure-Rust decoder via image-rs"),
        desc(FormatId::Gif, "GIF", "image/gif", &["gif"], FormatCategory::Standard, SupportStatus::Supported, "Pure-Rust decoder (first frame in Phase 2)"),
        desc(FormatId::Webp, "WebP", "image/webp", &["webp"], FormatCategory::Standard, SupportStatus::Supported, "Pure-Rust decoder via image-rs"),
        desc(FormatId::Tiff, "TIFF", "image/tiff", &["tif", "tiff"], FormatCategory::Standard, SupportStatus::Supported, "Pure-Rust decoder via image-rs"),
        // Modern
        desc(FormatId::Qoi, "QOI", "image/qoi", &["qoi"], FormatCategory::Modern, SupportStatus::Supported, "Pure-Rust decoder via image-rs"),
        desc(FormatId::Avif, "AVIF", "image/avif", &["avif"], FormatCategory::Modern, SupportStatus::Supported, "Decoded via Windows WIC (AV1 extension)"),
        desc(FormatId::Heic, "HEIC", "image/heic", &["heic"], FormatCategory::Modern, SupportStatus::Supported, "Decoded via Windows WIC (HEIF extension)"),
        desc(FormatId::Heif, "HEIF", "image/heif", &["heif", "hif"], FormatCategory::Modern, SupportStatus::Supported, "Decoded via Windows WIC (HEIF extension)"),
        desc(FormatId::Jxl, "JPEG XL", "image/jxl", &["jxl"], FormatCategory::Modern, SupportStatus::Supported, "Pure-Rust decoder via jxl-oxide"),
        // Professional
        desc(FormatId::Exr, "OpenEXR", "image/aces", &["exr"], FormatCategory::Professional, SupportStatus::Supported, "Pure-Rust HDR decoder via image-rs"),
        desc(FormatId::Hdr, "Radiance HDR", "image/vnd.radiance", &["hdr", "pic"], FormatCategory::Professional, SupportStatus::Supported, "Pure-Rust HDR decoder via image-rs"),
        desc(FormatId::Ico, "ICO", "image/x-icon", &["ico"], FormatCategory::Professional, SupportStatus::Supported, "Pure-Rust decoder via image-rs"),
        desc(FormatId::Tga, "TGA", "image/x-tga", &["tga", "targa"], FormatCategory::Professional, SupportStatus::Supported, "Pure-Rust decoder via image-rs"),
        desc(FormatId::Dds, "DDS", "image/vnd.ms-dds", &["dds"], FormatCategory::Professional, SupportStatus::Supported, "Pure-Rust decoder via image-rs"),
        desc(FormatId::Pnm, "PNM", "image/x-portable-anymap", &["pnm", "pbm", "pgm", "ppm"], FormatCategory::Professional, SupportStatus::Supported, "Pure-Rust decoder via image-rs"),
        desc(FormatId::Psd, "PSD", "image/vnd.adobe.photoshop", &["psd"], FormatCategory::Professional, SupportStatus::RequiresExternalCodec, "Dedicated PSD compositor planned"),
        desc(FormatId::Cur, "CUR", "image/x-win-bitmap", &["cur"], FormatCategory::Professional, SupportStatus::Supported, "Decoded via Windows WIC"),
        // Camera RAW — Windows WIC Raw Image Extension + pure-Rust embedded JPEG preview fallback
        desc(FormatId::Cr2, "Canon RAW (CR2)", "image/x-canon-cr2", &["cr2"], FormatCategory::Raw, SupportStatus::Supported, "WIC RAW codec or embedded JPEG preview"),
        desc(FormatId::Cr3, "Canon RAW (CR3)", "image/x-canon-cr3", &["cr3"], FormatCategory::Raw, SupportStatus::Supported, "WIC RAW codec or embedded JPEG preview"),
        desc(FormatId::Nef, "Nikon RAW (NEF)", "image/x-nikon-nef", &["nef"], FormatCategory::Raw, SupportStatus::Supported, "WIC RAW codec or embedded JPEG preview"),
        desc(FormatId::Nrw, "Nikon RAW (NRW)", "image/x-nikon-nrw", &["nrw"], FormatCategory::Raw, SupportStatus::Supported, "WIC RAW codec or embedded JPEG preview"),
        desc(FormatId::Arw, "Sony RAW (ARW)", "image/x-sony-arw", &["arw"], FormatCategory::Raw, SupportStatus::Supported, "WIC RAW codec or embedded JPEG preview"),
        desc(FormatId::Dng, "Adobe DNG", "image/x-adobe-dng", &["dng"], FormatCategory::Raw, SupportStatus::Supported, "WIC RAW codec or embedded JPEG preview"),
        desc(FormatId::Raf, "Fujifilm RAW (RAF)", "image/x-fuji-raf", &["raf"], FormatCategory::Raw, SupportStatus::Supported, "WIC RAW codec or embedded JPEG preview"),
        desc(FormatId::Orf, "Olympus RAW (ORF)", "image/x-olympus-orf", &["orf"], FormatCategory::Raw, SupportStatus::Supported, "WIC RAW codec or embedded JPEG preview"),
        desc(FormatId::Rw2, "Panasonic RAW (RW2)", "image/x-panasonic-rw2", &["rw2"], FormatCategory::Raw, SupportStatus::Supported, "WIC RAW codec or embedded JPEG preview"),
        desc(FormatId::Pef, "Pentax RAW (PEF)", "image/x-pentax-pef", &["pef"], FormatCategory::Raw, SupportStatus::Supported, "WIC RAW codec or embedded JPEG preview"),
        // Vector
        desc(FormatId::Svg, "SVG", "image/svg+xml", &["svg", "svgz"], FormatCategory::Vector, SupportStatus::Supported, "Pure-Rust vector renderer via resvg"),
        desc(FormatId::Eps, "EPS", "application/postscript", &["eps"], FormatCategory::Vector, SupportStatus::RequiresExternalCodec, "Requires PostScript interpreter (e.g. Ghostscript)"),
        // Video (native WebView2 playback + Windows Shell thumbnail extraction)
        desc(FormatId::Mp4, "MP4 Video", "video/mp4", &["mp4", "m4v"], FormatCategory::Video, SupportStatus::Supported, "Native WebView2 video playback"),
        desc(FormatId::Mov, "QuickTime Video", "video/quicktime", &["mov"], FormatCategory::Video, SupportStatus::Supported, "Native WebView2 video playback"),
        desc(FormatId::Webm, "WebM Video", "video/webm", &["webm"], FormatCategory::Video, SupportStatus::Supported, "Native WebView2 video playback"),
        desc(FormatId::Mkv, "Matroska Video", "video/x-matroska", &["mkv"], FormatCategory::Video, SupportStatus::Supported, "Native WebView2 video playback"),
        desc(FormatId::Avi, "AVI Video", "video/x-msvideo", &["avi"], FormatCategory::Video, SupportStatus::Supported, "Native WebView2 video playback"),
    ]
}

pub fn is_video_format(id: FormatId) -> bool {
    matches!(
        id,
        FormatId::Mp4 | FormatId::Mov | FormatId::Webm | FormatId::Mkv | FormatId::Avi
    )
}

pub fn is_video_extension(ext: &str) -> bool {
    matches!(
        ext.to_ascii_lowercase().as_str(),
        "mp4" | "m4v" | "mov" | "webm" | "mkv" | "avi"
    )
}

/// Detect whether a PNG file contains an APNG `acTL` animation control chunk.
pub fn is_animated_png(path: &Path) -> bool {
    let Ok(mut file) = File::open(path) else {
        return false;
    };
    let mut buf = [0u8; 4096];
    let Ok(n) = file.read(&mut buf) else {
        return false;
    };
    if n < 16 || &buf[..8] != b"\x89PNG\r\n\x1a\n" {
        return false;
    }
    buf[..n].windows(4).any(|w| w == b"acTL")
}

fn desc(
    id: FormatId,
    label: &str,
    mime_type: &str,
    extensions: &[&str],
    category: FormatCategory,
    status: SupportStatus,
    note: &str,
) -> FormatDescriptor {
    FormatDescriptor {
        id,
        label: label.to_string(),
        mime_type: mime_type.to_string(),
        extensions: extensions.iter().map(|s| s.to_string()).collect(),
        category,
        status,
        note: note.to_string(),
    }
}

pub fn descriptor_for(id: FormatId) -> FormatDescriptor {
    format_catalog()
        .into_iter()
        .find(|d| d.id == id)
        .unwrap_or_else(|| {
            desc(
                FormatId::Unknown,
                "Unknown",
                "application/octet-stream",
                &[],
                FormatCategory::Unknown,
                SupportStatus::Unsupported,
                "Unrecognized image format signature",
            )
        })
}

pub fn is_known_image_extension(ext: &str) -> bool {
    let lower = ext.to_ascii_lowercase();
    format_catalog()
        .iter()
        .any(|d| d.extensions.iter().any(|e| e == &lower))
}

pub fn is_supported_extension(ext: &str) -> bool {
    let lower = ext.to_ascii_lowercase();
    format_catalog()
        .iter()
        .any(|d| d.status == SupportStatus::Supported && d.extensions.iter().any(|e| e == &lower))
}

/// Detect format primarily from actual header bytes (magic numbers), falling back to extension
/// only for headerless formats like TGA or PNM variants.
pub fn detect_format(path: &Path) -> Result<DetectedFormat, std::io::Error> {
    let mut file = File::open(path)?;
    let mut header = [0u8; 512];
    let n = file.read(&mut header)?;
    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();

    Ok(detect_from_bytes(&header[..n], &ext))
}

pub fn detect_from_bytes(bytes: &[u8], file_extension: &str) -> DetectedFormat {
    let ext = file_extension.to_ascii_lowercase();
    let (magic_id, detected_by) = match detect_magic(bytes, &ext) {
        Some(id) => (id, "magic_bytes"),
        None => match detect_by_extension(&ext) {
            Some(id) => (id, "extension_fallback"),
            None => (FormatId::Unknown, "none"),
        },
    };

    let descriptor = descriptor_for(magic_id);
    let extension_mismatch = if detected_by == "magic_bytes" && !ext.is_empty() {
        let matches_own = descriptor.extensions.iter().any(|e| e == &ext);
        // RAW formats built on TIFF containers share TIFF header bytes; don't flag them as bogus mismatches.
        let tiff_raw_family = magic_id == FormatId::Tiff
            && matches!(
                ext.as_str(),
                "nef" | "nrw" | "arw" | "dng" | "pef" | "cr2"
            );
        !matches_own && !tiff_raw_family
    } else {
        false
    };

    DetectedFormat {
        descriptor,
        detected_by: detected_by.to_string(),
        file_extension: ext,
        extension_mismatch,
    }
}

fn detect_by_extension(ext: &str) -> Option<FormatId> {
    format_catalog()
        .into_iter()
        .find(|d| d.extensions.iter().any(|e| e == ext))
        .map(|d| d.id)
}

fn detect_magic(b: &[u8], ext: &str) -> Option<FormatId> {
    if b.len() >= 3 && b[0] == 0xFF && b[1] == 0xD8 && b[2] == 0xFF {
        return Some(FormatId::Jpeg);
    }
    if b.len() >= 8 && &b[0..8] == b"\x89PNG\r\n\x1a\n" {
        return Some(FormatId::Png);
    }
    if b.len() >= 6 && (&b[0..6] == b"GIF87a" || &b[0..6] == b"GIF89a") {
        return Some(FormatId::Gif);
    }
    if b.len() >= 12 && &b[0..4] == b"RIFF" && &b[8..12] == b"WEBP" {
        return Some(FormatId::Webp);
    }
    if b.len() >= 12 && &b[0..4] == b"RIFF" && &b[8..12] == b"AVI " {
        return Some(FormatId::Avi);
    }
    // EBML container (Matroska / WebM)
    if b.len() >= 4 && &b[0..4] == b"\x1A\x45\xDF\xA3" {
        if ext == "webm" {
            return Some(FormatId::Webm);
        }
        if b.windows(4).any(|w| w == b"webm") {
            return Some(FormatId::Webm);
        }
        return Some(FormatId::Mkv);
    }
    if b.len() >= 2 && &b[0..2] == b"BM" {
        return Some(FormatId::Bmp);
    }
    if b.len() >= 4 && &b[0..4] == b"qoif" {
        return Some(FormatId::Qoi);
    }
    if b.len() >= 4 && &b[0..4] == b"8BPS" {
        return Some(FormatId::Psd);
    }
    if b.len() >= 4 && &b[0..4] == b"DDS " {
        return Some(FormatId::Dds);
    }
    if b.len() >= 4 && &b[0..4] == b"\x76\x2F\x31\x01" {
        return Some(FormatId::Exr);
    }
    if b.len() >= 10 && (&b[0..10] == b"#?RADIANCE" || b.starts_with(b"#?RGBE")) {
        return Some(FormatId::Hdr);
    }
    if b.len() >= 4 && &b[0..4] == b"\x00\x00\x01\x00" {
        return Some(FormatId::Ico);
    }
    if b.len() >= 4 && &b[0..4] == b"\x00\x00\x02\x00" {
        return Some(FormatId::Cur);
    }
    // JPEG XL codestream or container
    if (b.len() >= 2 && b[0] == 0xFF && b[1] == 0x0A)
        || (b.len() >= 12 && &b[0..12] == b"\x00\x00\x00\x0CJXL \x0D\x0A\x87\x0A")
    {
        return Some(FormatId::Jxl);
    }
    // ISO BMFF container (HEIC / HEIF / AVIF / CR3 / MP4 / MOV)
    if b.len() >= 12 && &b[4..8] == b"ftyp" {
        let brand = &b[8..12];
        return match brand {
            b"avif" | b"avis" => Some(FormatId::Avif),
            b"heic" | b"heix" | b"hevc" | b"hevx" => Some(FormatId::Heic),
            b"mif1" | b"msf1" | b"heif" => Some(FormatId::Heif),
            b"crx " => Some(FormatId::Cr3),
            b"qt  " => Some(FormatId::Mov),
            b"isom" | b"iso2" | b"mp41" | b"mp42" | b"M4V " | b"avc1" => {
                if ext == "mov" {
                    Some(FormatId::Mov)
                } else {
                    Some(FormatId::Mp4)
                }
            }
            _ => None,
        };
    }
    // Fujifilm RAF
    if b.len() >= 16 && &b[0..15] == b"FUJIFILMCCD-RAW" {
        return Some(FormatId::Raf);
    }
    // Olympus ORF
    if b.len() >= 4 && (&b[0..4] == b"IIRO" || &b[0..4] == b"IIRS" || &b[0..4] == b"MMOR") {
        return Some(FormatId::Orf);
    }
    // Panasonic RW2
    if b.len() >= 4 && &b[0..4] == b"IIU\x00" {
        return Some(FormatId::Rw2);
    }
    // Canon CR2 (TIFF header + "CR" at offset 8)
    if b.len() >= 10 && &b[0..4] == b"II*\x00" && &b[8..10] == b"CR" {
        return Some(FormatId::Cr2);
    }
    // Standard TIFF (or TIFF-based RAW distinguished by extension when known)
    if b.len() >= 4 && (&b[0..4] == b"II*\x00" || &b[0..4] == b"MM\x00*") {
        return match ext {
            "nef" => Some(FormatId::Nef),
            "nrw" => Some(FormatId::Nrw),
            "arw" => Some(FormatId::Arw),
            "dng" => Some(FormatId::Dng),
            "pef" => Some(FormatId::Pef),
            "cr2" => Some(FormatId::Cr2),
            _ => Some(FormatId::Tiff),
        };
    }
    // PostScript / EPS
    if b.len() >= 4 && &b[0..4] == b"%!PS" {
        return Some(FormatId::Eps);
    }
    // PNM (P1..P6 ASCII magic)
    if b.len() >= 3
        && b[0] == b'P'
        && (b'1'..=b'6').contains(&b[1])
        && matches!(b[2], b'\n' | b'\r' | b' ' | b'\t')
    {
        return Some(FormatId::Pnm);
    }
    // SVG XML check (allow leading whitespace / BOM / <?xml ...?>)
    if let Ok(text) = std::str::from_utf8(b) {
        let trimmed = text.trim_start_matches('\u{feff}').trim_start();
        if trimmed.starts_with("<svg")
            || ((trimmed.starts_with("<?xml") || trimmed.starts_with("<!--"))
                && trimmed.to_ascii_lowercase().contains("<svg"))
        {
            return Some(FormatId::Svg);
        }
    }

    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_jpeg_even_with_wrong_extension() {
        let jpeg_magic = [0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10];
        let result = detect_from_bytes(&jpeg_magic, "png");
        assert_eq!(result.descriptor.id, FormatId::Jpeg);
        assert_eq!(result.detected_by, "magic_bytes");
        assert!(result.extension_mismatch);
    }

    #[test]
    fn detects_png_and_matches_extension() {
        let png_magic = b"\x89PNG\r\n\x1a\n\x00\x00\x00\x0dIHDR";
        let result = detect_from_bytes(png_magic, "png");
        assert_eq!(result.descriptor.id, FormatId::Png);
        assert!(!result.extension_mismatch);
        assert_eq!(result.descriptor.status, SupportStatus::Supported);
    }

    #[test]
    fn detects_avif_and_routes_to_wic_decoder() {
        let avif_magic = b"\x00\x00\x00\x20ftypavif\x00\x00\x00\x00";
        let result = detect_from_bytes(avif_magic, "avif");
        assert_eq!(result.descriptor.id, FormatId::Avif);
        assert_eq!(result.descriptor.status, SupportStatus::Supported);
    }

    #[test]
    fn detects_heic_and_svg() {
        let heic_magic = b"\x00\x00\x00\x18ftypheic\x00\x00\x00\x00";
        assert_eq!(detect_from_bytes(heic_magic, "heic").descriptor.id, FormatId::Heic);

        let svg = br#"<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg"></svg>"#;
        let svg_res = detect_from_bytes(svg, "svg");
        assert_eq!(svg_res.descriptor.id, FormatId::Svg);
        assert_eq!(svg_res.descriptor.status, SupportStatus::Supported);
    }

    #[test]
    fn detects_canon_cr2_signature() {
        let cr2 = b"II*\x00\x10\x00\x00\x00CR\x02\x00";
        let res = detect_from_bytes(cr2, "cr2");
        assert_eq!(res.descriptor.id, FormatId::Cr2);
        assert!(!res.extension_mismatch);
    }
}
