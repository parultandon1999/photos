use crate::image_engine::formats::{DetectedFormat, FormatId, SupportStatus};
use image::imageops::FilterType;
use image::{ColorType, DynamicImage, ImageEncoder, ImageFormat, ImageReader, Limits, RgbaImage};
use serde::{Deserialize, Serialize};
use std::fmt;
use std::fs::File;
use std::io::BufReader;
use std::path::Path;

/// Safety limits to prevent decompression bombs or runaway allocations.
const MAX_IMAGE_WIDTH: u32 = 24_000;
const MAX_IMAGE_HEIGHT: u32 = 24_000;
const MAX_ALLOC_BYTES: u64 = 512 * 1024 * 1024;

#[derive(Debug)]
pub enum DecodeError {
    NotFound(String),
    PermissionDenied(String),
    UnsupportedFormat { label: String, reason: String },
    CorruptData(String),
    ImageTooLarge(String),
    Io(String),
}

impl fmt::Display for DecodeError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            DecodeError::NotFound(p) => write!(f, "File not found: {p}"),
            DecodeError::PermissionDenied(p) => write!(f, "Permission denied: {p}"),
            DecodeError::UnsupportedFormat { label, reason } => {
                write!(f, "{label} cannot be decoded yet — {reason}")
            }
            DecodeError::CorruptData(msg) => write!(f, "Could not decode image data: {msg}"),
            DecodeError::ImageTooLarge(msg) => write!(f, "Image exceeds safety limits: {msg}"),
            DecodeError::Io(msg) => write!(f, "I/O error: {msg}"),
        }
    }
}

impl std::error::Error for DecodeError {}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DecodedImageMeta {
    pub width: u32,
    pub height: u32,
    pub color_space: String,
    pub bit_depth: u8,
    pub has_alpha: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HistogramData {
    pub red: Vec<u32>,
    pub green: Vec<u32>,
    pub blue: Vec<u32>,
    pub luminance: Vec<u32>,
    pub max_value: u32,
    pub sample_pixels: u64,
}

pub trait ImageDecoder: Send + Sync {
    fn supports(&self, format: FormatId) -> bool;
    fn decode(&self, path: &Path, format: FormatId, max_dim: Option<u32>) -> Result<DynamicImage, DecodeError>;
}

pub struct RasterDecoder;

impl RasterDecoder {
    fn to_image_format(format: FormatId) -> Option<ImageFormat> {
        match format {
            FormatId::Jpeg => Some(ImageFormat::Jpeg),
            FormatId::Png => Some(ImageFormat::Png),
            FormatId::Gif => Some(ImageFormat::Gif),
            FormatId::Webp => Some(ImageFormat::WebP),
            FormatId::Bmp => Some(ImageFormat::Bmp),
            FormatId::Tiff => Some(ImageFormat::Tiff),
            FormatId::Qoi => Some(ImageFormat::Qoi),
            FormatId::Ico => Some(ImageFormat::Ico),
            FormatId::Tga => Some(ImageFormat::Tga),
            FormatId::Dds => Some(ImageFormat::Dds),
            FormatId::Hdr => Some(ImageFormat::Hdr),
            FormatId::Exr => Some(ImageFormat::OpenExr),
            FormatId::Pnm => Some(ImageFormat::Pnm),
            _ => None,
        }
    }
}

impl ImageDecoder for RasterDecoder {
    fn supports(&self, format: FormatId) -> bool {
        Self::to_image_format(format).is_some()
    }

    fn decode(&self, path: &Path, format: FormatId, _max_dim: Option<u32>) -> Result<DynamicImage, DecodeError> {
        let img_format = Self::to_image_format(format).ok_or_else(|| DecodeError::UnsupportedFormat {
            label: format!("{format:?}"),
            reason: "No raster decoder registered for this format".to_string(),
        })?;

        let file = File::open(path).map_err(|err| map_io_err(path, err))?;
        let mut reader = ImageReader::with_format(BufReader::new(file), img_format);

        let mut limits = Limits::default();
        limits.max_image_width = Some(MAX_IMAGE_WIDTH);
        limits.max_image_height = Some(MAX_IMAGE_HEIGHT);
        limits.max_alloc = Some(MAX_ALLOC_BYTES);
        reader.limits(limits);

        reader.decode().map_err(|err| match err {
            image::ImageError::Limits(l) => DecodeError::ImageTooLarge(l.to_string()),
            other => DecodeError::CorruptData(other.to_string()),
        })
    }
}

pub struct SvgDecoder;

impl ImageDecoder for SvgDecoder {
    fn supports(&self, format: FormatId) -> bool {
        format == FormatId::Svg
    }

    fn decode(&self, path: &Path, _format: FormatId, max_dim: Option<u32>) -> Result<DynamicImage, DecodeError> {
        let bytes = std::fs::read(path).map_err(|err| map_io_err(path, err))?;
        let options = resvg::usvg::Options::default();
        let tree = resvg::usvg::Tree::from_data(&bytes, &options)
            .map_err(|err| DecodeError::CorruptData(format!("Invalid SVG: {err}")))?;

        let size = tree.size();
        let src_w = size.width().max(1.0);
        let src_h = size.height().max(1.0);
        let target_max = max_dim.unwrap_or(2048).clamp(64, 4096) as f32;
        let scale = (target_max / src_w.max(src_h)).min(4.0).max(0.05);

        let out_w = (src_w * scale).round().max(1.0) as u32;
        let out_h = (src_h * scale).round().max(1.0) as u32;

        let mut pixmap = resvg::tiny_skia::Pixmap::new(out_w, out_h)
            .ok_or_else(|| DecodeError::ImageTooLarge(format!("SVG target {out_w}x{out_h}")))?;

        let transform = resvg::tiny_skia::Transform::from_scale(scale, scale);
        resvg::render(&tree, transform, &mut pixmap.as_mut());

        // tiny-skia outputs premultiplied RGBA; convert to straight RGBA for clean display & histogram
        let mut rgba = pixmap.take();
        for px in rgba.chunks_exact_mut(4) {
            let a = px[3] as u32;
            if a > 0 && a < 255 {
                px[0] = ((px[0] as u32 * 255 + a / 2) / a).min(255) as u8;
                px[1] = ((px[1] as u32 * 255 + a / 2) / a).min(255) as u8;
                px[2] = ((px[2] as u32 * 255 + a / 2) / a).min(255) as u8;
            }
        }

        let buf = RgbaImage::from_raw(out_w, out_h, rgba)
            .ok_or_else(|| DecodeError::CorruptData("SVG pixel buffer mismatch".to_string()))?;
        Ok(DynamicImage::ImageRgba8(buf))
    }
}

pub struct JxlDecoder;

impl ImageDecoder for JxlDecoder {
    fn supports(&self, format: FormatId) -> bool {
        format == FormatId::Jxl
    }

    fn decode(&self, path: &Path, _format: FormatId, _max_dim: Option<u32>) -> Result<DynamicImage, DecodeError> {
        crate::image_engine::jxl_decoder::decode_jxl(path)
    }
}

pub struct WicAndRawDecoder;

impl WicAndRawDecoder {
    fn is_raw(format: FormatId) -> bool {
        matches!(
            format,
            FormatId::Cr2
                | FormatId::Cr3
                | FormatId::Nef
                | FormatId::Nrw
                | FormatId::Arw
                | FormatId::Dng
                | FormatId::Raf
                | FormatId::Orf
                | FormatId::Rw2
                | FormatId::Pef
        )
    }
}

impl ImageDecoder for WicAndRawDecoder {
    fn supports(&self, format: FormatId) -> bool {
        matches!(
            format,
            FormatId::Avif | FormatId::Heic | FormatId::Heif | FormatId::Cur
        ) || Self::is_raw(format)
    }

    fn decode(&self, path: &Path, format: FormatId, _max_dim: Option<u32>) -> Result<DynamicImage, DecodeError> {
        // For Camera RAW files, try full pure-Rust sensor demosaicing (rawler) first,
        // then native Windows WIC codec, then embedded JPEG preview extraction as fallback.
        if Self::is_raw(format) {
            if let Ok(img) = crate::image_engine::raw_develop::decode_raw_sensor(path) {
                return Ok(img);
            }
            if let Ok(img) = crate::image_engine::wic_decoder::decode_with_wic(path) {
                return Ok(img);
            }
            return crate::image_engine::raw_preview::extract_raw_embedded_jpeg(path);
        }

        // For modern formats (HEIC, HEIF, AVIF, CUR), use Windows WIC codec.
        crate::image_engine::wic_decoder::decode_with_wic(path)
    }
}

pub struct DecoderRegistry {
    decoders: Vec<Box<dyn ImageDecoder>>,
}

impl Default for DecoderRegistry {
    fn default() -> Self {
        Self {
            decoders: vec![
                Box::new(RasterDecoder),
                Box::new(SvgDecoder),
                Box::new(JxlDecoder),
                Box::new(WicAndRawDecoder),
            ],
        }
    }
}

impl DecoderRegistry {
    pub fn decode(
        &self,
        path: &Path,
        detected: &DetectedFormat,
        max_dim: Option<u32>,
    ) -> Result<DynamicImage, DecodeError> {
        if detected.descriptor.status != SupportStatus::Supported {
            return Err(DecodeError::UnsupportedFormat {
                label: detected.descriptor.label.clone(),
                reason: detected.descriptor.note.clone(),
            });
        }

        let decoder = self
            .decoders
            .iter()
            .find(|d| d.supports(detected.descriptor.id))
            .ok_or_else(|| DecodeError::UnsupportedFormat {
                label: detected.descriptor.label.clone(),
                reason: detected.descriptor.note.clone(),
            })?;

        decoder.decode(path, detected.descriptor.id, max_dim)
    }
}

pub fn describe_color(color: ColorType) -> (String, u8, bool) {
    let (space, depth, alpha) = match color {
        ColorType::L8 => ("Grayscale", 8, false),
        ColorType::La8 => ("Grayscale + Alpha", 8, true),
        ColorType::Rgb8 => ("RGB", 8, false),
        ColorType::Rgba8 => ("RGBA", 8, true),
        ColorType::L16 => ("Grayscale", 16, false),
        ColorType::La16 => ("Grayscale + Alpha", 16, true),
        ColorType::Rgb16 => ("RGB", 16, false),
        ColorType::Rgba16 => ("RGBA", 16, true),
        ColorType::Rgb32F => ("RGB (Float)", 32, false),
        ColorType::Rgba32F => ("RGBA (Float)", 32, true),
        _ => ("Unknown", 8, false),
    };
    (space.to_string(), depth, alpha)
}

/// Apply standard EXIF Orientation tag values (1–8).
pub fn apply_exif_orientation(img: DynamicImage, orientation: Option<u32>) -> DynamicImage {
    match orientation.unwrap_or(1) {
        2 => img.fliph(),
        3 => img.rotate180(),
        4 => img.flipv(),
        5 => img.rotate90().fliph(),
        6 => img.rotate90(),
        7 => img.rotate270().fliph(),
        8 => img.rotate270(),
        _ => img,
    }
}

pub fn downscale_if_needed(img: DynamicImage, max_dim: Option<u32>) -> DynamicImage {
    let Some(limit) = max_dim else {
        return img;
    };
    if img.width() <= limit && img.height() <= limit {
        return img;
    }
    img.resize(limit, limit, FilterType::CatmullRom)
}

pub fn encode_as_png_bytes(img: &DynamicImage) -> Result<Vec<u8>, DecodeError> {
    let rgba = img.to_rgba8();
    let (w, h) = rgba.dimensions();
    let mut out = Vec::with_capacity((w as usize * h as usize).min(4 * 1024 * 1024));
    let encoder = image::codecs::png::PngEncoder::new_with_quality(
        &mut out,
        image::codecs::png::CompressionType::Fast,
        image::codecs::png::FilterType::Sub,
    );
    encoder
        .write_image(rgba.as_raw(), w, h, image::ExtendedColorType::Rgba8)
        .map_err(|err| DecodeError::CorruptData(format!("PNG encode failed: {err}")))?;
    Ok(out)
}

/// Compute a 256-bin RGB + Rec.709 luminance histogram (strided for ultra-large images).
pub fn compute_histogram(img: &DynamicImage) -> HistogramData {
    let rgba = img.to_rgba8();
    let (w, h) = rgba.dimensions();
    let total = w as u64 * h as u64;
    let step = if total > 2_000_000 {
        ((total as f64 / 1_000_000.0).sqrt().ceil() as usize).max(1)
    } else {
        1
    };

    let mut red = vec![0u32; 256];
    let mut green = vec![0u32; 256];
    let mut blue = vec![0u32; 256];
    let mut luminance = vec![0u32; 256];
    let mut sample_pixels = 0u64;

    let raw = rgba.as_raw();
    for y in (0..h as usize).step_by(step) {
        let row_start = y * w as usize * 4;
        for x in (0..w as usize).step_by(step) {
            let idx = row_start + x * 4;
            let r = raw[idx];
            let g = raw[idx + 1];
            let b = raw[idx + 2];
            red[r as usize] += 1;
            green[g as usize] += 1;
            blue[b as usize] += 1;
            let lum = ((0.2126 * r as f32) + (0.7152 * g as f32) + (0.0722 * b as f32))
                .round()
                .clamp(0.0, 255.0) as usize;
            luminance[lum] += 1;
            sample_pixels += 1;
        }
    }

    let max_value = red
        .iter()
        .chain(green.iter())
        .chain(blue.iter())
        .chain(luminance.iter())
        .copied()
        .max()
        .unwrap_or(1)
        .max(1);

    HistogramData {
        red,
        green,
        blue,
        luminance,
        max_value,
        sample_pixels,
    }
}

fn map_io_err(path: &Path, err: std::io::Error) -> DecodeError {
    let display = path.to_string_lossy().into_owned();
    match err.kind() {
        std::io::ErrorKind::NotFound => DecodeError::NotFound(display),
        std::io::ErrorKind::PermissionDenied => DecodeError::PermissionDenied(display),
        _ => DecodeError::Io(err.to_string()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::{ImageBuffer, Rgb};

    #[test]
    fn encodes_and_computes_histogram_for_synthetic_image() {
        let img = DynamicImage::ImageRgb8(ImageBuffer::from_pixel(16, 16, Rgb([100, 150, 200])));
        let png = encode_as_png_bytes(&img).expect("png encoding should succeed");
        assert!(png.starts_with(b"\x89PNG\r\n\x1a\n"));

        let hist = compute_histogram(&img);
        assert_eq!(hist.sample_pixels, 256);
        assert_eq!(hist.red[100], 256);
        assert_eq!(hist.green[150], 256);
        assert_eq!(hist.blue[200], 256);
    }

    #[test]
    fn exif_orientation_rotates_dimensions() {
        let img = DynamicImage::ImageRgb8(ImageBuffer::new(20, 10));
        let rotated = apply_exif_orientation(img, Some(6));
        assert_eq!(rotated.width(), 10);
        assert_eq!(rotated.height(), 20);
    }
}
