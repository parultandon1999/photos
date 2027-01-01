use crate::image_engine::decoder::DecodeError;
use image::{DynamicImage, ImageReader};
use std::fs::File;
use std::io::{Cursor, Read};
use std::path::Path;

/// Extract the largest embedded JPEG preview from a Camera RAW container (CR2, NEF, ARW, DNG,
/// RAF, ORF, RW2, PEF, etc.). Almost every modern camera stores a high-res JPEG preview inside
/// the RAW file, so users see instant previews even without Microsoft's Raw Image Extension.
pub fn extract_raw_embedded_jpeg(path: &Path) -> Result<DynamicImage, DecodeError> {
    let file = File::open(path).map_err(|err| DecodeError::Io(err.to_string()))?;
    // Cap scan at 96 MB so malformed giant files cannot exhaust memory.
    let meta = file.metadata().map_err(|err| DecodeError::Io(err.to_string()))?;
    let read_len = (meta.len() as usize).min(96 * 1024 * 1024);
    let mut data = Vec::with_capacity(read_len);
    file.take(read_len as u64)
        .read_to_end(&mut data)
        .map_err(|err| DecodeError::Io(err.to_string()))?;

    let mut best: Option<(usize, DynamicImage)> = None;
    let mut pos = 0usize;

    // Scan for JPEG Start-of-Image (FF D8 FF E0/E1/E2/DB) markers after file header
    while pos + 4 < data.len() {
        if data[pos] == 0xFF
            && data[pos + 1] == 0xD8
            && data[pos + 2] == 0xFF
            && matches!(data[pos + 3], 0xE0 | 0xE1 | 0xE2 | 0xDB | 0xC0 | 0xC4)
        {
            // Find candidate EOI (FF D9) scanning forward; ignore tiny thumbnails < 20 KB
            let slice = &data[pos..];
            let max_end = slice.len().min(32 * 1024 * 1024);
            if let Some(end_offset) = find_jpeg_end(&slice[..max_end]) {
                let candidate = &slice[..end_offset];
                if candidate.len() >= 16 * 1024 {
                    if let Ok(reader) =
                        ImageReader::with_format(Cursor::new(candidate), image::ImageFormat::Jpeg)
                            .decode()
                    {
                        let pixels = reader.width() as usize * reader.height() as usize;
                        // Prefer largest embedded preview (full-size JPEG over tiny EXIF thumb)
                        if best.as_ref().map(|(p, _)| pixels > *p).unwrap_or(true) {
                            best = Some((pixels, reader));
                            // Good enough if we already found a >= 1.5 MP preview
                            if pixels >= 1_500_000 {
                                break;
                            }
                        }
                    }
                }
                pos += end_offset;
                continue;
            }
        }
        pos += 1;
    }

    best.map(|(_, img)| img).ok_or_else(|| DecodeError::UnsupportedFormat {
        label: "Camera RAW".to_string(),
        reason: "No embedded JPEG preview found and Windows RAW codec is unavailable".to_string(),
    })
}

fn find_jpeg_end(buf: &[u8]) -> Option<usize> {
    // Search forward for the JPEG End-of-Image marker FF D9 after a reasonable minimum header
    if buf.len() < 64 {
        return None;
    }
    let mut i = 16;
    while i + 1 < buf.len() {
        if buf[i] == 0xFF && buf[i + 1] == 0xD9 {
            return Some(i + 2);
        }
        i += 1;
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::{ImageBuffer, Rgb};

    #[test]
    fn extracts_embedded_jpeg_from_synthetic_raw_container() {
        let dir = std::env::temp_dir().join("photos_raw_preview_test");
        let _ = std::fs::create_dir_all(&dir);
        let raw_path = dir.join("sample.cr2");

        // Build a valid JPEG payload >= 16 KB (256x256 noisy pattern)
        let img = ImageBuffer::from_fn(256, 256, |x, y| {
            Rgb([((x * 13 + y * 7) & 255) as u8, ((x * 5 ^ y * 19) & 255) as u8, ((x + y * 11) & 255) as u8])
        });
        let mut jpeg_bytes = Vec::new();
        image::codecs::jpeg::JpegEncoder::new_with_quality(&mut jpeg_bytes, 95)
            .encode_image(&DynamicImage::ImageRgb8(img))
            .expect("jpeg encode");

        let mut raw_bytes = b"II*\x00\x10\x00\x00\x00CR\x02\x00\x00\x00\x00\x00".to_vec();
        raw_bytes.extend_from_slice(&jpeg_bytes);
        raw_bytes.extend_from_slice(&[0u8; 256]);
        std::fs::write(&raw_path, &raw_bytes).expect("write raw");

        let decoded = extract_raw_embedded_jpeg(&raw_path).expect("should extract preview");
        assert_eq!(decoded.width(), 256);
        assert_eq!(decoded.height(), 256);

        let _ = std::fs::remove_dir_all(&dir);
    }
}
