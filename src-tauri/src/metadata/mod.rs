//! Phase 2 — EXIF/IPTC/XMP metadata extraction and orientation handling.

use crate::image_engine::decoder::DecodedImageMeta;
use crate::image_engine::formats::{detect_format, DetectedFormat};
use crate::image_engine::probe_image_meta;
use chrono::{DateTime, Utc};
use exif::{In, Reader, Tag, Value};
use serde::{Deserialize, Serialize};
use std::fs::{self, File};
use std::io::BufReader;
use std::path::Path;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FileInfo {
    pub file_name: String,
    pub full_path: String,
    pub extension: String,
    pub size_bytes: u64,
    pub created_at: Option<String>,
    pub modified_at: Option<String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExifInfo {
    pub orientation: Option<u32>,
    pub date_taken: Option<String>,
    pub camera_make: Option<String>,
    pub camera_model: Option<String>,
    pub lens_model: Option<String>,
    pub iso: Option<u32>,
    pub aperture: Option<String>,
    pub shutter_speed: Option<String>,
    pub focal_length: Option<String>,
    pub color_space: Option<String>,
    pub gps_latitude: Option<f64>,
    pub gps_longitude: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImageInspection {
    pub file: FileInfo,
    pub format: DetectedFormat,
    pub image: Option<DecodedImageMeta>,
    pub exif: ExifInfo,
    pub is_video: bool,
    pub is_animated: bool,
    pub decode_error: Option<String>,
}

pub fn inspect_image(path: &Path) -> Result<ImageInspection, String> {
    if !path.exists() {
        return Err(format!("File not found: {}", path.display()));
    }
    if !path.is_file() {
        return Err(format!("Path is not a file: {}", path.display()));
    }

    let meta = fs::metadata(path).map_err(|err| format!("Unable to read file metadata: {err}"))?;
    let file_name = path
        .file_name()
        .map(|s| s.to_string_lossy().into_owned())
        .unwrap_or_default();
    let extension = path
        .extension()
        .map(|s| s.to_string_lossy().to_ascii_lowercase())
        .unwrap_or_default();

    let created_at = meta.created().ok().map(format_system_time);
    let modified_at = meta.modified().ok().map(format_system_time);

    let file_info = FileInfo {
        file_name,
        full_path: path.to_string_lossy().into_owned(),
        extension,
        size_bytes: meta.len(),
        created_at,
        modified_at,
    };

    let format = detect_format(path).map_err(|err| format!("Format detection failed: {err}"))?;
    let is_video = crate::image_engine::formats::is_video_format(format.descriptor.id);
    let is_animated = format.descriptor.id == crate::image_engine::formats::FormatId::Gif
        || (format.descriptor.id == crate::image_engine::formats::FormatId::Png
            && crate::image_engine::formats::is_animated_png(path));
    let exif = if is_video {
        ExifInfo::default()
    } else {
        extract_exif(path).unwrap_or_default()
    };
    let image = if is_video {
        None
    } else {
        probe_image_meta(path, &format, exif.orientation)
    };
    let decode_error = if format.descriptor.status
        != crate::image_engine::formats::SupportStatus::Supported
    {
        Some(format!(
            "{} is recognized ({}) but cannot be decoded yet: {}",
            format.descriptor.label, format.descriptor.mime_type, format.descriptor.note
        ))
    } else {
        None
    };

    Ok(ImageInspection {
        file: file_info,
        format,
        image,
        exif,
        is_video,
        is_animated,
        decode_error,
    })
}

pub fn extract_exif(path: &Path) -> Option<ExifInfo> {
    let file = File::open(path).ok()?;
    let mut reader = BufReader::new(file);
    let exif = Reader::new().read_from_container(&mut reader).ok()?;

    let field_str = |tag: Tag| -> Option<String> {
        exif.get_field(tag, In::PRIMARY)
            .map(|f| f.display_value().to_string().trim_matches('"').trim().to_string())
            .filter(|s| !s.is_empty())
    };

    let orientation = exif
        .get_field(Tag::Orientation, In::PRIMARY)
        .and_then(|f| f.value.get_uint(0));

    let iso = exif
        .get_field(Tag::PhotographicSensitivity, In::PRIMARY)
        .and_then(|f| f.value.get_uint(0));

    let aperture = exif
        .get_field(Tag::FNumber, In::PRIMARY)
        .map(|f| f.display_value().with_unit(&exif).to_string())
        .or_else(|| field_str(Tag::ApertureValue));

    let shutter_speed = exif
        .get_field(Tag::ExposureTime, In::PRIMARY)
        .map(|f| f.display_value().with_unit(&exif).to_string());

    let focal_length = exif
        .get_field(Tag::FocalLength, In::PRIMARY)
        .map(|f| f.display_value().with_unit(&exif).to_string());

    let gps_latitude = extract_gps_coord(&exif, Tag::GPSLatitude, Tag::GPSLatitudeRef, 'S');
    let gps_longitude = extract_gps_coord(&exif, Tag::GPSLongitude, Tag::GPSLongitudeRef, 'W');

    Some(ExifInfo {
        orientation,
        date_taken: field_str(Tag::DateTimeOriginal).or_else(|| field_str(Tag::DateTime)),
        camera_make: field_str(Tag::Make),
        camera_model: field_str(Tag::Model),
        lens_model: field_str(Tag::LensModel),
        iso,
        aperture,
        shutter_speed,
        focal_length,
        color_space: field_str(Tag::ColorSpace),
        gps_latitude,
        gps_longitude,
    })
}

fn extract_gps_coord(
    exif: &exif::Exif,
    coord_tag: Tag,
    ref_tag: Tag,
    negative_ref: char,
) -> Option<f64> {
    let field = exif.get_field(coord_tag, In::PRIMARY)?;
    let Value::Rational(ref rationals) = field.value else {
        return None;
    };
    if rationals.len() < 3 {
        return None;
    }

    let deg = rationals[0].to_f64();
    let min = rationals[1].to_f64();
    let sec = rationals[2].to_f64();
    let mut decimal = deg + min / 60.0 + sec / 3600.0;

    if let Some(ref_field) = exif.get_field(ref_tag, In::PRIMARY) {
        let ref_str = ref_field.display_value().to_string();
        if ref_str.trim().starts_with(negative_ref) {
            decimal = -decimal;
        }
    }

    Some((decimal * 1_000_000.0).round() / 1_000_000.0)
}

fn format_system_time(time: std::time::SystemTime) -> String {
    let dt: DateTime<Utc> = time.into();
    dt.to_rfc3339()
}
