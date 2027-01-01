use std::path::{Path, PathBuf};
use std::process::Command;

/// Validate a proposed single filename (no directory separators, no reserved characters).
pub fn validate_new_filename(raw: &str) -> Result<String, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err("Filename cannot be empty.".to_string());
    }
    if trimmed == "." || trimmed == ".." {
        return Err("Invalid filename.".to_string());
    }
    let forbidden = ['/', '\\', ':', '*', '?', '"', '<', '>', '|', '\0'];
    if trimmed.chars().any(|c| forbidden.contains(&c)) {
        return Err("Filename contains invalid characters.".to_string());
    }
    Ok(trimmed.to_string())
}

/// Safely rename a file inside its current directory without overwriting an existing file.
pub fn rename_file_safely(current_path: &Path, new_name: &str) -> Result<PathBuf, String> {
    let safe_name = validate_new_filename(new_name)?;
    let parent = current_path
        .parent()
        .ok_or_else(|| "File has no parent directory.".to_string())?;
    let target = parent.join(&safe_name);

    if target == current_path {
        return Ok(target);
    }

    // Refuse accidental overwrite (case-insensitive check on Windows matters only if different files)
    let same_ci = current_path
        .file_name()
        .map(|s| s.to_string_lossy().eq_ignore_ascii_case(&safe_name))
        .unwrap_or(false);
    if target.exists() && !same_ci {
        return Err(format!("A file named '{safe_name}' already exists in this folder."));
    }

    std::fs::rename(current_path, &target)
        .map_err(|err| format!("Failed to rename file: {err}"))?;
    Ok(target)
}

/// Move a file to the OS Recycle Bin / Trash instead of permanently deleting it.
pub fn move_to_trash(path: &Path) -> Result<(), String> {
    if !path.exists() {
        return Err(format!("File no longer exists: {}", path.display()));
    }
    trash::delete(path).map_err(|err| format!("Could not move file to Recycle Bin: {err}"))
}

/// Open the OS file manager and select the given file (no shell interpolation).
pub fn reveal_in_file_manager(path: &Path) -> Result<(), String> {
    if !path.exists() {
        return Err(format!("File not found: {}", path.display()));
    }

    #[cfg(target_os = "windows")]
    {
        let canonical = path.to_string_lossy().into_owned();
        Command::new("explorer.exe")
            .arg(format!("/select,{canonical}"))
            .spawn()
            .map_err(|err| format!("Failed to open Explorer: {err}"))?;
        return Ok(());
    }

    #[cfg(target_os = "macos")]
    {
        Command::new("open")
            .arg("-R")
            .arg(path)
            .spawn()
            .map_err(|err| format!("Failed to reveal in Finder: {err}"))?;
        return Ok(());
    }

    #[cfg(all(unix, not(target_os = "macos")))]
    {
        let target = path.parent().unwrap_or(path);
        Command::new("xdg-open")
            .arg(target)
            .spawn()
            .map_err(|err| format!("Failed to open file manager: {err}"))?;
        return Ok(());
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_unsafe_filenames() {
        assert!(validate_new_filename("").is_err());
        assert!(validate_new_filename("../secret.jpg").is_err());
        assert!(validate_new_filename("bad:name?.png").is_err());
        assert_eq!(validate_new_filename("vacation_01.jpg").unwrap(), "vacation_01.jpg");
    }
}
