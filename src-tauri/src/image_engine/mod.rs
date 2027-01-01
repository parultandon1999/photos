//! Phase 2 — Modular image format detection, decoder registry, and rendering pipeline.

pub mod bg_remove;
pub mod decoder;
pub mod editor;
pub mod formats;
pub mod inpaint;
pub mod jxl_decoder;
pub mod onnx_bg;
pub mod onnx_lama;
pub mod pro_editor;
pub mod raw_develop;
pub mod raw_preview;
pub mod wic_decoder;

use decoder::{
    apply_exif_orientation, compute_histogram, describe_color, downscale_if_needed,
    encode_as_png_bytes, DecodeError, DecoderRegistry, DecodedImageMeta, HistogramData,
};
use formats::{detect_format, format_catalog, DetectedFormat, FormatDescriptor, FormatId, SupportStatus};
use image::ImageReader;
use std::path::Path;

pub fn list_supported_formats() -> Vec<FormatDescriptor> {
    format_catalog()
}

/// Read dimensions/color metadata without necessarily decoding huge rasters to RGBA PNG bytes.
pub fn probe_image_meta(
    path: &Path,
    detected: &DetectedFormat,
    orientation: Option<u32>,
) -> Option<DecodedImageMeta> {
    if detected.descriptor.status != SupportStatus::Supported {
        return None;
    }

    if detected.descriptor.id == FormatId::Svg {
        let bytes = std::fs::read(path).ok()?;
        let tree = resvg::usvg::Tree::from_data(&bytes, &resvg::usvg::Options::default()).ok()?;
        let sz = tree.size();
        return Some(DecodedImageMeta {
            width: sz.width().round().max(1.0) as u32,
            height: sz.height().round().max(1.0) as u32,
            color_space: "Vector (RGBA)".to_string(),
            bit_depth: 8,
            has_alpha: true,
        });
    }

    if detected.descriptor.id == FormatId::Jxl {
        let (mut w, mut h) = jxl_decoder::probe_jxl_dimensions(path)?;
        if matches!(orientation.unwrap_or(1), 5 | 6 | 7 | 8) {
            std::mem::swap(&mut w, &mut h);
        }
        return Some(DecodedImageMeta {
            width: w,
            height: h,
            color_space: "RGBA".to_string(),
            bit_depth: 8,
            has_alpha: true,
        });
    }

    if matches!(
        detected.descriptor.id,
        FormatId::Avif
            | FormatId::Heic
            | FormatId::Heif
            | FormatId::Cur
            | FormatId::Cr2
            | FormatId::Cr3
            | FormatId::Nef
            | FormatId::Nrw
            | FormatId::Arw
            | FormatId::Dng
            | FormatId::Raf
            | FormatId::Orf
            | FormatId::Rw2
            | FormatId::Pef
    ) {
        if let Some((mut w, mut h)) = wic_decoder::probe_wic_dimensions(path) {
            if matches!(orientation.unwrap_or(1), 5 | 6 | 7 | 8) {
                std::mem::swap(&mut w, &mut h);
            }
            return Some(DecodedImageMeta {
                width: w,
                height: h,
                color_space: "RGBA (WIC)".to_string(),
                bit_depth: 8,
                has_alpha: false,
            });
        }
        return None;
    }

    let reader = ImageReader::open(path).ok()?.with_guessed_format().ok()?;
    let (mut w, mut h) = reader.into_dimensions().ok()?;
    // Swap dimensions visually if EXIF orientation rotates 90/270 degrees.
    if matches!(orientation.unwrap_or(1), 5 | 6 | 7 | 8) {
        std::mem::swap(&mut w, &mut h);
    }

    // Grab color space cheaply if header decoding succeeds for standard formats, else report RGB.
    let (color_space, bit_depth, has_alpha) = match detected.descriptor.id {
        FormatId::Png | FormatId::Webp | FormatId::Ico | FormatId::Qoi => ("RGBA".to_string(), 8, true),
        FormatId::Hdr | FormatId::Exr => ("RGB (HDR Float)".to_string(), 32, false),
        _ => ("RGB".to_string(), 8, false),
    };

    Some(DecodedImageMeta {
        width: w,
        height: h,
        color_space,
        bit_depth,
        has_alpha,
    })
}

/// Decode an image, apply EXIF orientation, optionally cap its max side length, and encode PNG bytes.
pub fn decode_image_preview(
    path: &Path,
    orientation: Option<u32>,
    max_dim: Option<u32>,
) -> Result<(Vec<u8>, DecodedImageMeta), DecodeError> {
    let detected = detect_format(path).map_err(|err| DecodeError::Io(err.to_string()))?;
    let registry = DecoderRegistry::default();
    let img = registry.decode(path, &detected, max_dim)?;
    let (color_space, bit_depth, has_alpha) = describe_color(img.color());

    let oriented = apply_exif_orientation(img, orientation);
    let orig_w = oriented.width();
    let orig_h = oriented.height();
    let resized = downscale_if_needed(oriented, max_dim);
    let png_bytes = encode_as_png_bytes(&resized)?;

    Ok((
        png_bytes,
        DecodedImageMeta {
            width: orig_w,
            height: orig_h,
            color_space,
            bit_depth,
            has_alpha,
        },
    ))
}

pub fn extract_image_histogram(
    path: &Path,
    orientation: Option<u32>,
) -> Result<HistogramData, DecodeError> {
    let detected = detect_format(path).map_err(|err| DecodeError::Io(err.to_string()))?;
    let registry = DecoderRegistry::default();
    let img = registry.decode(path, &detected, Some(1024))?;
    let oriented = apply_exif_orientation(img, orientation);
    Ok(compute_histogram(&oriented))
}
