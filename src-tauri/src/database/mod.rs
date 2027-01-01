//! Phase 3 — SQLite library database, schema, migrations, and query layer.

pub mod models;
pub mod organization;

use chrono::Utc;
use models::{
    ExistingFileSignature, LibraryFolder, LibraryQuery, LibraryQueryResult, LibraryStats,
    MediaItem, UpsertMediaRecord,
};
use rusqlite::{params, Connection, OptionalExtension};
use std::collections::HashSet;
use std::fs;
use std::path::Path;
use std::sync::Mutex;

const MIGRATION_001_SQL: &str = include_str!("../../migrations/001_initial.sql");
const MIGRATION_002_SQL: &str = include_str!("../../migrations/002_people_and_video.sql");

pub struct Database {
    conn: Mutex<Connection>,
}

impl Database {
    pub fn open(db_path: &Path) -> Result<Self, String> {
        if let Some(parent) = db_path.parent() {
            fs::create_dir_all(parent)
                .map_err(|err| format!("Failed to create database directory: {err}"))?;
        }

        let conn = Connection::open(db_path)
            .map_err(|err| format!("Failed to open SQLite database: {err}"))?;

        conn.execute_batch(
            "PRAGMA journal_mode = WAL;
             PRAGMA synchronous = NORMAL;
             PRAGMA foreign_keys = ON;
             PRAGMA temp_store = MEMORY;
             PRAGMA busy_timeout = 5000;",
        )
        .map_err(|err| format!("Failed to configure SQLite PRAGMAs: {err}"))?;

        let db = Self {
            conn: Mutex::new(conn),
        };
        db.run_migrations()?;
        Ok(db)
    }

    #[cfg(test)]
    pub fn open_in_memory() -> Result<Self, String> {
        let conn = Connection::open_in_memory()
            .map_err(|err| format!("Failed to open in-memory SQLite: {err}"))?;
        conn.execute_batch("PRAGMA foreign_keys = ON;")
            .map_err(|err| format!("PRAGMA failed: {err}"))?;
        let db = Self {
            conn: Mutex::new(conn),
        };
        db.run_migrations()?;
        Ok(db)
    }

    fn run_migrations(&self) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|_| "Database lock poisoned".to_string())?;
        conn.execute(
            "CREATE TABLE IF NOT EXISTS schema_migrations (
                version INTEGER PRIMARY KEY,
                applied_at TEXT NOT NULL
            )",
            [],
        )
        .map_err(|err| format!("Migration table creation failed: {err}"))?;

        let already_applied: bool = conn
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM schema_migrations WHERE version = 1)",
                [],
                |row| row.get(0),
            )
            .map_err(|err| format!("Migration check failed: {err}"))?;

        if !already_applied {
            let tx = conn
                .unchecked_transaction()
                .map_err(|err| format!("Failed to start migration transaction: {err}"))?;
            tx.execute_batch(MIGRATION_001_SQL)
                .map_err(|err| format!("Migration 001 failed: {err}"))?;
            tx.execute(
                "INSERT INTO schema_migrations (version, applied_at) VALUES (1, ?1)",
                params![Utc::now().to_rfc3339()],
            )
            .map_err(|err| format!("Failed to record migration 001: {err}"))?;
            tx.commit()
                .map_err(|err| format!("Failed to commit migration 001: {err}"))?;
        }

        let mig2_applied: bool = conn
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM schema_migrations WHERE version = 2)",
                [],
                |row| row.get(0),
            )
            .map_err(|err| format!("Migration 2 check failed: {err}"))?;

        if !mig2_applied {
            let tx = conn
                .unchecked_transaction()
                .map_err(|err| format!("Failed to start migration 2 transaction: {err}"))?;
            tx.execute_batch(MIGRATION_002_SQL)
                .map_err(|err| format!("Migration 002 failed: {err}"))?;
            tx.execute(
                "INSERT INTO schema_migrations (version, applied_at) VALUES (2, ?1)",
                params![Utc::now().to_rfc3339()],
            )
            .map_err(|err| format!("Failed to record migration 002: {err}"))?;
            tx.commit()
                .map_err(|err| format!("Failed to commit migration 002: {err}"))?;
        }

        Ok(())
    }

    pub fn add_or_get_folder(&self, path: &str, label: &str) -> Result<LibraryFolder, String> {
        let conn = self.conn.lock().map_err(|_| "Database lock poisoned".to_string())?;
        let now = Utc::now().to_rfc3339();

        conn.execute(
            "INSERT INTO folders (path, label, added_at)
             VALUES (?1, ?2, ?3)
             ON CONFLICT(path) DO NOTHING",
            params![path, label, now],
        )
        .map_err(|err| format!("Failed to insert folder: {err}"))?;

        conn.query_row(
            "SELECT f.id, f.path, f.label, f.added_at, f.last_scanned_at,
                    COUNT(m.id) AS item_count,
                    COALESCE(SUM(m.size_bytes), 0) AS total_bytes
             FROM folders f
             LEFT JOIN media_items m ON m.folder_id = f.id
             WHERE f.path = ?1
             GROUP BY f.id",
            params![path],
            map_folder_row,
        )
        .map_err(|err| format!("Failed to read folder row: {err}"))
    }

    pub fn get_folder(&self, folder_id: i64) -> Result<Option<LibraryFolder>, String> {
        let conn = self.conn.lock().map_err(|_| "Database lock poisoned".to_string())?;
        conn.query_row(
            "SELECT f.id, f.path, f.label, f.added_at, f.last_scanned_at,
                    COUNT(m.id) AS item_count,
                    COALESCE(SUM(m.size_bytes), 0) AS total_bytes
             FROM folders f
             LEFT JOIN media_items m ON m.folder_id = f.id
             WHERE f.id = ?1
             GROUP BY f.id",
            params![folder_id],
            map_folder_row,
        )
        .optional()
        .map_err(|err| format!("Failed to read folder: {err}"))
    }

    pub fn list_folders(&self) -> Result<Vec<LibraryFolder>, String> {
        let conn = self.conn.lock().map_err(|_| "Database lock poisoned".to_string())?;
        let mut stmt = conn
            .prepare(
                "SELECT f.id, f.path, f.label, f.added_at, f.last_scanned_at,
                        COUNT(m.id) AS item_count,
                        COALESCE(SUM(m.size_bytes), 0) AS total_bytes
                 FROM folders f
                 LEFT JOIN media_items m ON m.folder_id = f.id
                 GROUP BY f.id
                 ORDER BY f.added_at DESC",
            )
            .map_err(|err| format!("Failed to prepare folder query: {err}"))?;

        let rows = stmt
            .query_map([], map_folder_row)
            .map_err(|err| format!("Failed to query folders: {err}"))?;

        rows.collect::<Result<Vec<_>, _>>()
            .map_err(|err| format!("Failed to collect folders: {err}"))
    }

    pub fn remove_folder(&self, folder_id: i64) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|_| "Database lock poisoned".to_string())?;
        conn.execute("DELETE FROM folders WHERE id = ?1", params![folder_id])
            .map_err(|err| format!("Failed to remove folder: {err}"))?;
        Ok(())
    }

    pub fn mark_folder_scanned(&self, folder_id: i64) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|_| "Database lock poisoned".to_string())?;
        conn.execute(
            "UPDATE folders SET last_scanned_at = ?1 WHERE id = ?2",
            params![Utc::now().to_rfc3339(), folder_id],
        )
        .map_err(|err| format!("Failed to update folder scan time: {err}"))?;
        Ok(())
    }

    pub fn existing_signatures_for_folder(
        &self,
        folder_id: i64,
    ) -> Result<Vec<ExistingFileSignature>, String> {
        let conn = self.conn.lock().map_err(|_| "Database lock poisoned".to_string())?;
        let mut stmt = conn
            .prepare("SELECT path, size_bytes, modified_at FROM media_items WHERE folder_id = ?1")
            .map_err(|err| format!("Failed to prepare signature query: {err}"))?;

        let rows = stmt
            .query_map(params![folder_id], |row| {
                Ok(ExistingFileSignature {
                    path: row.get(0)?,
                    size_bytes: row.get(1)?,
                    modified_at: row.get(2)?,
                })
            })
            .map_err(|err| format!("Failed to read signatures: {err}"))?;

        rows.collect::<Result<Vec<_>, _>>()
            .map_err(|err| format!("Failed to collect signatures: {err}"))
    }

    pub fn upsert_media_batch(&self, records: &[UpsertMediaRecord]) -> Result<(), String> {
        if records.is_empty() {
            return Ok(());
        }
        let conn = self.conn.lock().map_err(|_| "Database lock poisoned".to_string())?;
        let tx = conn
            .unchecked_transaction()
            .map_err(|err| format!("Failed to start upsert transaction: {err}"))?;
        let now = Utc::now().to_rfc3339();

        {
            let mut stmt = tx
                .prepare_cached(
                    "INSERT INTO media_items (
                        folder_id, path, file_name, extension, format_id, format_label, mime_type,
                        support_status, size_bytes, width, height, orientation, aspect_ratio,
                        date_taken, modified_at, created_at, added_at,
                        camera_make, camera_model, lens_model, iso, aperture, shutter_speed,
                        focal_length, gps_lat, gps_lon, color_space, bit_depth, has_alpha,
                        thumb_key, indexed_at
                    ) VALUES (
                        ?1, ?2, ?3, ?4, ?5, ?6, ?7,
                        ?8, ?9, ?10, ?11, ?12, ?13,
                        ?14, ?15, ?16, ?17,
                        ?18, ?19, ?20, ?21, ?22, ?23,
                        ?24, ?25, ?26, ?27, ?28, ?29,
                        ?30, ?31
                    )
                    ON CONFLICT(path) DO UPDATE SET
                        folder_id = excluded.folder_id,
                        file_name = excluded.file_name,
                        extension = excluded.extension,
                        format_id = excluded.format_id,
                        format_label = excluded.format_label,
                        mime_type = excluded.mime_type,
                        support_status = excluded.support_status,
                        size_bytes = excluded.size_bytes,
                        width = excluded.width,
                        height = excluded.height,
                        orientation = excluded.orientation,
                        aspect_ratio = excluded.aspect_ratio,
                        date_taken = excluded.date_taken,
                        modified_at = excluded.modified_at,
                        created_at = excluded.created_at,
                        camera_make = excluded.camera_make,
                        camera_model = excluded.camera_model,
                        lens_model = excluded.lens_model,
                        iso = excluded.iso,
                        aperture = excluded.aperture,
                        shutter_speed = excluded.shutter_speed,
                        focal_length = excluded.focal_length,
                        gps_lat = excluded.gps_lat,
                        gps_lon = excluded.gps_lon,
                        color_space = excluded.color_space,
                        bit_depth = excluded.bit_depth,
                        has_alpha = excluded.has_alpha,
                        thumb_key = excluded.thumb_key,
                        indexed_at = excluded.indexed_at",
                )
                .map_err(|err| format!("Failed to prepare media upsert: {err}"))?;

            for r in records {
                stmt.execute(params![
                    r.folder_id,
                    r.path,
                    r.file_name,
                    r.extension,
                    r.format_id,
                    r.format_label,
                    r.mime_type,
                    r.support_status,
                    r.size_bytes,
                    r.width,
                    r.height,
                    r.orientation,
                    r.aspect_ratio,
                    r.date_taken,
                    r.modified_at,
                    r.created_at,
                    now,
                    r.camera_make,
                    r.camera_model,
                    r.lens_model,
                    r.iso,
                    r.aperture,
                    r.shutter_speed,
                    r.focal_length,
                    r.gps_lat,
                    r.gps_lon,
                    r.color_space,
                    r.bit_depth.map(|b| b as i64),
                    if r.has_alpha { 1i64 } else { 0i64 },
                    r.thumb_key,
                    now,
                ])
                .map_err(|err| format!("Failed to upsert media item '{}': {err}", r.path))?;
            }
        }

        tx.commit()
            .map_err(|err| format!("Failed to commit media batch: {err}"))?;
        Ok(())
    }

    pub fn prune_missing_in_folder(
        &self,
        folder_id: i64,
        seen_paths: &HashSet<String>,
    ) -> Result<usize, String> {
        let conn = self.conn.lock().map_err(|_| "Database lock poisoned".to_string())?;
        let existing: Vec<(i64, String)> = {
            let mut stmt = conn
                .prepare("SELECT id, path FROM media_items WHERE folder_id = ?1")
                .map_err(|err| format!("Failed to prepare prune query: {err}"))?;
            let rows = stmt
                .query_map(params![folder_id], |row| Ok((row.get(0)?, row.get(1)?)))
                .map_err(|err| format!("Failed to scan prune rows: {err}"))?;
            rows.collect::<Result<Vec<_>, _>>()
                .map_err(|err| format!("Failed to collect prune rows: {err}"))?
        };

        let missing_ids: Vec<i64> = existing
            .into_iter()
            .filter(|(_, p)| !seen_paths.contains(p))
            .map(|(id, _)| id)
            .collect();

        if missing_ids.is_empty() {
            return Ok(0);
        }

        let tx = conn
            .unchecked_transaction()
            .map_err(|err| format!("Failed to start prune tx: {err}"))?;
        {
            let mut del = tx
                .prepare_cached("DELETE FROM media_items WHERE id = ?1")
                .map_err(|err| format!("Failed to prepare delete: {err}"))?;
            for id in &missing_ids {
                del.execute(params![id])
                    .map_err(|err| format!("Failed to delete stale item {id}: {err}"))?;
            }
        }
        tx.commit()
            .map_err(|err| format!("Failed to commit prune tx: {err}"))?;
        Ok(missing_ids.len())
    }

    pub fn query_items(&self, query: &LibraryQuery) -> Result<LibraryQueryResult, String> {
        let conn = self.conn.lock().map_err(|_| "Database lock poisoned".to_string())?;

        let mut conditions: Vec<String> = Vec::new();
        let mut bind_values: Vec<rusqlite::types::Value> = Vec::new();

        if let Some(folder_id) = query.folder_id {
            conditions.push("folder_id = ?".to_string());
            bind_values.push(rusqlite::types::Value::Integer(folder_id));
        }

        if let Some(album_id) = query.album_id {
            conditions.push(
                "EXISTS (SELECT 1 FROM album_items ai WHERE ai.media_item_id = media_items.id AND ai.album_id = ?)"
                    .to_string(),
            );
            bind_values.push(rusqlite::types::Value::Integer(album_id));
        }

        if query.favorites_only.unwrap_or(false) {
            conditions.push("is_favorite = 1".to_string());
        }

        if query.geotagged_only.unwrap_or(false) {
            conditions.push("gps_lat IS NOT NULL AND gps_lon IS NOT NULL".to_string());
        }

        if let Some(people) = query.people_filter.as_deref() {
            match people {
                "any" => conditions.push("COALESCE(face_count, 0) >= 1".to_string()),
                "single" => conditions.push("face_count = 1".to_string()),
                "group" => conditions.push("COALESCE(face_count, 0) >= 2".to_string()),
                "none" => conditions.push("face_count = 0".to_string()),
                _ => {}
            }
        }

        if let Some(fmt_filter) = query.format_filter.as_deref() {
            let trimmed = fmt_filter.trim().to_lowercase();
            if !trimmed.is_empty() && trimmed != "all" {
                if trimmed == "raw" {
                    conditions.push(
                        "extension IN ('cr2','cr3','nef','nrw','arw','dng','raf','orf','rw2','pef')"
                            .to_string(),
                    );
                } else {
                    conditions.push("LOWER(format_id) = ?".to_string());
                    bind_values.push(rusqlite::types::Value::Text(trimmed));
                }
            }
        }

        if let Some(smart) = query.smart_collection.as_deref() {
            match smart {
                "recent" => {
                    let cutoff = (Utc::now() - chrono::Duration::days(7)).to_rfc3339();
                    conditions.push("added_at >= ?".to_string());
                    bind_values.push(rusqlite::types::Value::Text(cutoff));
                }
                "large" => {
                    conditions.push("COALESCE(width, 0) * COALESCE(height, 0) >= 8000000".to_string());
                }
                "raw" => {
                    conditions.push(
                        "extension IN ('cr2','cr3','nef','nrw','arw','dng','raf','orf','rw2','pef')"
                            .to_string(),
                    );
                }
                "screenshots" => {
                    conditions.push(
                        "(LOWER(file_name) LIKE '%screenshot%' OR LOWER(file_name) LIKE '%screen shot%')"
                            .to_string(),
                    );
                }
                _ => {}
            }
        }

        if let Some(raw_search) = query.search.as_deref() {
            let trimmed = raw_search.trim();
            if !trimmed.is_empty() {
                let pattern = format!("%{}%", trimmed.to_lowercase());
                conditions.push(
                    "(LOWER(file_name) LIKE ? OR LOWER(extension) LIKE ? OR LOWER(path) LIKE ? OR LOWER(COALESCE(camera_model, '')) LIKE ? OR LOWER(format_label) LIKE ? OR EXISTS (SELECT 1 FROM album_items ai JOIN albums a ON a.id = ai.album_id WHERE ai.media_item_id = media_items.id AND LOWER(a.name) LIKE ?))"
                        .to_string(),
                );
                for _ in 0..6 {
                    bind_values.push(rusqlite::types::Value::Text(pattern.clone()));
                }
            }
        }

        let where_clause = if conditions.is_empty() {
            String::new()
        } else {
            format!("WHERE {}", conditions.join(" AND "))
        };

        let dir = if query
            .sort_direction
            .as_deref()
            .map(|d| d.eq_ignore_ascii_case("asc"))
            .unwrap_or(false)
        {
            "ASC"
        } else {
            "DESC"
        };

        let order_expr = match query.sort_field.as_deref().unwrap_or("date") {
            "name" => format!("file_name COLLATE NOCASE {dir}, id ASC"),
            "size" => format!("size_bytes {dir}, file_name COLLATE NOCASE ASC"),
            "resolution" => format!("COALESCE(width, 0) * COALESCE(height, 0) {dir}, file_name COLLATE NOCASE ASC"),
            "format" => format!("format_label COLLATE NOCASE {dir}, file_name COLLATE NOCASE ASC"),
            _ => format!("COALESCE(date_taken, modified_at, added_at) {dir}, id DESC"),
        };

        let count_sql = format!("SELECT COUNT(*) FROM media_items {where_clause}");
        let total: i64 = conn
            .query_row(
                &count_sql,
                rusqlite::params_from_iter(bind_values.iter().cloned()),
                |row| row.get(0),
            )
            .map_err(|err| format!("Failed to count media items: {err}"))?;

        let limit = query.limit.unwrap_or(2000).clamp(1, 20_000);
        let offset = query.offset.unwrap_or(0).max(0);

        let sql = format!(
            "SELECT id, folder_id, path, file_name, extension, format_id, format_label, mime_type,
                    support_status, size_bytes, width, height, orientation, aspect_ratio,
                    date_taken, modified_at, created_at, added_at,
                    camera_make, camera_model, is_favorite, has_alpha, thumb_key, gps_lat, gps_lon, face_count
             FROM media_items
             {where_clause}
             ORDER BY {order_expr}
             LIMIT ? OFFSET ?"
        );

        let mut query_params = bind_values;
        query_params.push(rusqlite::types::Value::Integer(limit));
        query_params.push(rusqlite::types::Value::Integer(offset));

        let mut stmt = conn
            .prepare(&sql)
            .map_err(|err| format!("Failed to prepare media query: {err}"))?;
        let rows = stmt
            .query_map(rusqlite::params_from_iter(query_params), map_media_row)
            .map_err(|err| format!("Failed to execute media query: {err}"))?;

        let items = rows
            .collect::<Result<Vec<_>, _>>()
            .map_err(|err| format!("Failed to collect media items: {err}"))?;

        Ok(LibraryQueryResult { items, total })
    }

    pub fn get_media_by_id(&self, item_id: i64) -> Result<Option<MediaItem>, String> {
        let conn = self.conn.lock().map_err(|_| "Database lock poisoned".to_string())?;
        conn.query_row(
            "SELECT id, folder_id, path, file_name, extension, format_id, format_label, mime_type,
                    support_status, size_bytes, width, height, orientation, aspect_ratio,
                    date_taken, modified_at, created_at, added_at,
                    camera_make, camera_model, is_favorite, has_alpha, thumb_key, gps_lat, gps_lon, face_count
             FROM media_items
             WHERE id = ?1",
            params![item_id],
            map_media_row,
        )
        .optional()
        .map_err(|err| format!("Failed to fetch media item {item_id}: {err}"))
    }

    pub fn get_stats(&self, thumb_cache_bytes: u64) -> Result<LibraryStats, String> {
        let conn = self.conn.lock().map_err(|_| "Database lock poisoned".to_string())?;
        let (total_items, total_bytes, favorite_count): (i64, i64, i64) = conn
            .query_row(
                "SELECT COUNT(*), COALESCE(SUM(size_bytes), 0), COALESCE(SUM(is_favorite), 0)
                 FROM media_items",
                [],
                |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
            )
            .map_err(|err| format!("Failed to query library stats: {err}"))?;

        let total_folders: i64 = conn
            .query_row("SELECT COUNT(*) FROM folders", [], |row| row.get(0))
            .map_err(|err| format!("Failed to count folders: {err}"))?;

        Ok(LibraryStats {
            total_items,
            total_folders,
            total_bytes,
            favorite_count,
            thumb_cache_bytes,
        })
    }
}

fn map_folder_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<LibraryFolder> {
    Ok(LibraryFolder {
        id: row.get(0)?,
        path: row.get(1)?,
        label: row.get(2)?,
        added_at: row.get(3)?,
        last_scanned_at: row.get(4)?,
        item_count: row.get(5)?,
        total_bytes: row.get(6)?,
    })
}

fn map_media_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<MediaItem> {
    let width: Option<i64> = row.get(10)?;
    let height: Option<i64> = row.get(11)?;
    let orientation: Option<i64> = row.get(12)?;
    let is_fav: i64 = row.get(20)?;
    let has_alpha: i64 = row.get(21)?;
    Ok(MediaItem {
        id: row.get(0)?,
        folder_id: row.get(1)?,
        path: row.get(2)?,
        file_name: row.get(3)?,
        extension: row.get(4)?,
        format_id: row.get(5)?,
        format_label: row.get(6)?,
        mime_type: row.get(7)?,
        support_status: row.get(8)?,
        size_bytes: row.get(9)?,
        width: width.map(|v| v as u32),
        height: height.map(|v| v as u32),
        orientation: orientation.map(|v| v as u32),
        aspect_ratio: row.get(13)?,
        date_taken: row.get(14)?,
        modified_at: row.get(15)?,
        created_at: row.get(16)?,
        added_at: row.get(17)?,
        camera_make: row.get(18)?,
        camera_model: row.get(19)?,
        is_favorite: is_fav != 0,
        has_alpha: has_alpha != 0,
        thumb_key: row.get(22)?,
        gps_lat: row.get(23)?,
        gps_lon: row.get(24)?,
        face_count: row.get(25)?,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_record(folder_id: i64, path: &str, name: &str, size: i64) -> UpsertMediaRecord {
        UpsertMediaRecord {
            folder_id,
            path: path.to_string(),
            file_name: name.to_string(),
            extension: "jpg".to_string(),
            format_id: "jpeg".to_string(),
            format_label: "JPEG".to_string(),
            mime_type: "image/jpeg".to_string(),
            support_status: "supported".to_string(),
            size_bytes: size,
            width: Some(1920),
            height: Some(1080),
            orientation: Some(1),
            aspect_ratio: Some(16.0 / 9.0),
            date_taken: Some("2027-01-01T10:00:00Z".to_string()),
            modified_at: Some("2027-01-01T10:00:00Z".to_string()),
            created_at: None,
            camera_make: Some("Fujifilm".to_string()),
            camera_model: Some("X-T5".to_string()),
            lens_model: None,
            iso: Some(160),
            aperture: Some("f/2.8".to_string()),
            shutter_speed: Some("1/500 s".to_string()),
            focal_length: Some("35 mm".to_string()),
            gps_lat: None,
            gps_lon: None,
            color_space: Some("RGB".to_string()),
            bit_depth: Some(8),
            has_alpha: false,
            thumb_key: "abc123".to_string(),
        }
    }

    #[test]
    fn creates_folder_upserts_queries_and_prunes() {
        let db = Database::open_in_memory().expect("in-memory DB should initialize");
        let folder = db.add_or_get_folder("C:/Pics", "Pics").expect("folder created");

        db.upsert_media_batch(&[
            sample_record(folder.id, "C:/Pics/a.jpg", "a.jpg", 2000),
            sample_record(folder.id, "C:/Pics/b.jpg", "b.jpg", 5000),
        ])
        .expect("batch upsert should succeed");

        let res = db
            .query_items(&LibraryQuery {
                sort_field: Some("size".to_string()),
                sort_direction: Some("desc".to_string()),
                ..Default::default()
            })
            .expect("query should succeed");
        assert_eq!(res.total, 2);
        assert_eq!(res.items[0].file_name, "b.jpg");

        let search_res = db
            .query_items(&LibraryQuery {
                search: Some("x-t5".to_string()),
                ..Default::default()
            })
            .expect("search should succeed");
        assert_eq!(search_res.total, 2);

        let mut seen = HashSet::new();
        seen.insert("C:/Pics/b.jpg".to_string());
        let pruned = db.prune_missing_in_folder(folder.id, &seen).expect("prune ok");
        assert_eq!(pruned, 1);
    }
}
