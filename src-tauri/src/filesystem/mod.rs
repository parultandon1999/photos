//! Phase 2/3/4 — Safe filesystem scanning, path validation, file operations, and folder watching.

pub mod ops;

use crate::image_engine::formats::is_known_image_extension;
use std::fs;
use std::path::{Path, PathBuf};

/// Validate that a path points to an existing regular file.
pub fn validate_existing_file(raw: &str) -> Result<PathBuf, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err("Empty file path provided.".to_string());
    }
    let path = PathBuf::from(trimmed);
    if !path.exists() {
        return Err(format!("File does not exist: {}", path.display()));
    }
    if !path.is_file() {
        return Err(format!("Path is not a file: {}", path.display()));
    }
    Ok(path)
}

/// Return sorted paths of sibling image files inside the same folder so Arrow Left/Right
/// navigation works seamlessly when opening any single image in Phase 2.
pub fn list_sibling_images(path: &Path) -> Result<Vec<String>, String> {
    let parent = path
        .parent()
        .ok_or_else(|| "File has no parent directory.".to_string())?;

    let entries = fs::read_dir(parent)
        .map_err(|err| format!("Failed to read folder '{}': {err}", parent.display()))?;

    let mut siblings: Vec<PathBuf> = entries
        .filter_map(|entry| entry.ok())
        .map(|entry| entry.path())
        .filter(|p| {
            p.is_file()
                && p.extension()
                    .and_then(|e| e.to_str())
                    .map(is_known_image_extension)
                    .unwrap_or(false)
        })
        .collect();

    siblings.sort_by(|a, b| {
        let an = a
            .file_name()
            .map(|s| s.to_string_lossy().to_lowercase())
            .unwrap_or_default();
        let bn = b
            .file_name()
            .map(|s| s.to_string_lossy().to_lowercase())
            .unwrap_or_default();
        an.cmp(&bn)
    });

    Ok(siblings
        .into_iter()
        .map(|p| p.to_string_lossy().into_owned())
        .collect())
}
