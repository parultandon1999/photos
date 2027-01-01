use crate::database::models::{Album, SmartCollectionCounts};
use crate::database::Database;
use chrono::{Duration, Utc};
use rusqlite::{params, OptionalExtension};

impl Database {
    pub fn set_favorite(&self, item_id: i64, is_favorite: bool) -> Result<bool, String> {
        let conn = self.conn.lock().map_err(|_| "Database lock poisoned".to_string())?;
        conn.execute(
            "UPDATE media_items SET is_favorite = ?1 WHERE id = ?2",
            params![if is_favorite { 1i64 } else { 0i64 }, item_id],
        )
        .map_err(|err| format!("Failed to update favorite state: {err}"))?;
        Ok(is_favorite)
    }

    pub fn toggle_favorite_by_path(&self, path: &str) -> Result<Option<bool>, String> {
        let conn = self.conn.lock().map_err(|_| "Database lock poisoned".to_string())?;
        let current: Option<(i64, i64)> = conn
            .query_row(
                "SELECT id, is_favorite FROM media_items WHERE path = ?1",
                params![path],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
            .optional()
            .map_err(|err| format!("Failed to lookup item favorite state: {err}"))?;

        let Some((id, fav)) = current else {
            return Ok(None);
        };
        let next = fav == 0;
        conn.execute(
            "UPDATE media_items SET is_favorite = ?1 WHERE id = ?2",
            params![if next { 1i64 } else { 0i64 }, id],
        )
        .map_err(|err| format!("Failed to toggle favorite: {err}"))?;
        Ok(Some(next))
    }

    pub fn create_album(&self, name: &str) -> Result<Album, String> {
        let trimmed = name.trim();
        if trimmed.is_empty() {
            return Err("Album name cannot be empty.".to_string());
        }
        let conn = self.conn.lock().map_err(|_| "Database lock poisoned".to_string())?;
        let now = Utc::now().to_rfc3339();
        conn.execute(
            "INSERT INTO albums (name, created_at, updated_at) VALUES (?1, ?2, ?2)",
            params![trimmed, now],
        )
        .map_err(|err| format!("Failed to create album: {err}"))?;
        let id = conn.last_insert_rowid();
        Ok(Album {
            id,
            name: trimmed.to_string(),
            cover_item_id: None,
            cover_has_alpha: false,
            item_count: 0,
            created_at: now.clone(),
            updated_at: now,
        })
    }

    pub fn rename_album(&self, album_id: i64, name: &str) -> Result<(), String> {
        let trimmed = name.trim();
        if trimmed.is_empty() {
            return Err("Album name cannot be empty.".to_string());
        }
        let conn = self.conn.lock().map_err(|_| "Database lock poisoned".to_string())?;
        conn.execute(
            "UPDATE albums SET name = ?1, updated_at = ?2 WHERE id = ?3",
            params![trimmed, Utc::now().to_rfc3339(), album_id],
        )
        .map_err(|err| format!("Failed to rename album: {err}"))?;
        Ok(())
    }

    pub fn delete_album(&self, album_id: i64) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|_| "Database lock poisoned".to_string())?;
        conn.execute("DELETE FROM albums WHERE id = ?1", params![album_id])
            .map_err(|err| format!("Failed to delete album: {err}"))?;
        Ok(())
    }

    pub fn list_albums(&self) -> Result<Vec<Album>, String> {
        let conn = self.conn.lock().map_err(|_| "Database lock poisoned".to_string())?;
        let mut stmt = conn
            .prepare(
                "SELECT a.id, a.name,
                        COALESCE(a.cover_item_id, (
                            SELECT ai.media_item_id
                            FROM album_items ai
                            WHERE ai.album_id = a.id
                            ORDER BY ai.added_at DESC
                            LIMIT 1
                        )) AS resolved_cover_id,
                        COUNT(ai_all.media_item_id) AS item_count,
                        a.created_at,
                        a.updated_at
                 FROM albums a
                 LEFT JOIN album_items ai_all ON ai_all.album_id = a.id
                 GROUP BY a.id
                 ORDER BY a.updated_at DESC, a.name COLLATE NOCASE ASC",
            )
            .map_err(|err| format!("Failed to prepare albums query: {err}"))?;

        let raw_albums: Vec<Album> = stmt
            .query_map([], |row| {
                Ok(Album {
                    id: row.get(0)?,
                    name: row.get(1)?,
                    cover_item_id: row.get(2)?,
                    cover_has_alpha: false,
                    item_count: row.get(3)?,
                    created_at: row.get(4)?,
                    updated_at: row.get(5)?,
                })
            })
            .map_err(|err| format!("Failed to query albums: {err}"))?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|err| format!("Failed to collect albums: {err}"))?;

        // Fill cover_has_alpha so thumbnail blob MIME type matches cleanly.
        let mut albums = Vec::with_capacity(raw_albums.len());
        for mut album in raw_albums {
            if let Some(cid) = album.cover_item_id {
                let has_alpha: Option<i64> = conn
                    .query_row(
                        "SELECT has_alpha FROM media_items WHERE id = ?1",
                        params![cid],
                        |row| row.get(0),
                    )
                    .optional()
                    .unwrap_or(None);
                album.cover_has_alpha = has_alpha.unwrap_or(0) != 0;
            }
            albums.push(album);
        }

        Ok(albums)
    }

    pub fn add_items_to_album(&self, album_id: i64, item_ids: &[i64]) -> Result<usize, String> {
        if item_ids.is_empty() {
            return Ok(0);
        }
        let conn = self.conn.lock().map_err(|_| "Database lock poisoned".to_string())?;
        let tx = conn
            .unchecked_transaction()
            .map_err(|err| format!("Failed to start album tx: {err}"))?;
        let now = Utc::now().to_rfc3339();
        let mut added = 0usize;
        {
            let mut stmt = tx
                .prepare_cached(
                    "INSERT INTO album_items (album_id, media_item_id, added_at)
                     VALUES (?1, ?2, ?3)
                     ON CONFLICT(album_id, media_item_id) DO NOTHING",
                )
                .map_err(|err| format!("Failed to prepare album insert: {err}"))?;
            for id in item_ids {
                added += stmt
                    .execute(params![album_id, id, now])
                    .map_err(|err| format!("Failed to add item to album: {err}"))?;
            }
        }
        tx.execute(
            "UPDATE albums SET updated_at = ?1 WHERE id = ?2",
            params![now, album_id],
        )
        .map_err(|err| format!("Failed to bump album updated_at: {err}"))?;
        tx.commit()
            .map_err(|err| format!("Failed to commit album tx: {err}"))?;
        Ok(added)
    }

    pub fn remove_items_from_album(&self, album_id: i64, item_ids: &[i64]) -> Result<(), String> {
        if item_ids.is_empty() {
            return Ok(());
        }
        let conn = self.conn.lock().map_err(|_| "Database lock poisoned".to_string())?;
        let tx = conn
            .unchecked_transaction()
            .map_err(|err| format!("Failed to start album remove tx: {err}"))?;
        {
            let mut stmt = tx
                .prepare_cached("DELETE FROM album_items WHERE album_id = ?1 AND media_item_id = ?2")
                .map_err(|err| format!("Failed to prepare album remove: {err}"))?;
            for id in item_ids {
                stmt.execute(params![album_id, id])
                    .map_err(|err| format!("Failed to remove item from album: {err}"))?;
            }
        }
        tx.execute(
            "UPDATE albums SET cover_item_id = NULL WHERE id = ?1 AND cover_item_id IN (SELECT id FROM media_items WHERE id = cover_item_id AND NOT EXISTS (SELECT 1 FROM album_items WHERE album_id = ?1 AND media_item_id = cover_item_id))",
            params![album_id],
        )
        .ok();
        tx.commit()
            .map_err(|err| format!("Failed to commit album remove tx: {err}"))?;
        Ok(())
    }

    pub fn get_smart_collection_counts(&self) -> Result<SmartCollectionCounts, String> {
        let conn = self.conn.lock().map_err(|_| "Database lock poisoned".to_string())?;
        let cutoff = (Utc::now() - Duration::days(7)).to_rfc3339();

        let recently_added: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM media_items WHERE added_at >= ?1",
                params![cutoff],
                |row| row.get(0),
            )
            .map_err(|err| format!("Smart count failed: {err}"))?;

        let large_images: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM media_items WHERE COALESCE(width, 0) * COALESCE(height, 0) >= 8000000",
                [],
                |row| row.get(0),
            )
            .map_err(|err| format!("Smart count failed: {err}"))?;

        let raw_images: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM media_items WHERE extension IN ('cr2','cr3','nef','nrw','arw','dng','raf','orf','rw2','pef')",
                [],
                |row| row.get(0),
            )
            .map_err(|err| format!("Smart count failed: {err}"))?;

        let screenshots: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM media_items WHERE LOWER(file_name) LIKE '%screenshot%' OR LOWER(file_name) LIKE '%screen shot%'",
                [],
                |row| row.get(0),
            )
            .map_err(|err| format!("Smart count failed: {err}"))?;

        let geotagged: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM media_items WHERE gps_lat IS NOT NULL AND gps_lon IS NOT NULL",
                [],
                |row| row.get(0),
            )
            .map_err(|err| format!("Smart count failed: {err}"))?;

        Ok(SmartCollectionCounts {
            recently_added,
            large_images,
            raw_images,
            screenshots,
            geotagged,
        })
    }

    pub fn update_media_path_and_name(
        &self,
        item_id: i64,
        new_path: &str,
        new_name: &str,
        new_ext: &str,
    ) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|_| "Database lock poisoned".to_string())?;
        conn.execute(
            "UPDATE media_items SET path = ?1, file_name = ?2, extension = ?3 WHERE id = ?4",
            params![new_path, new_name, new_ext, item_id],
        )
        .map_err(|err| format!("Failed to update media filename in DB: {err}"))?;
        Ok(())
    }

    pub fn delete_media_row(&self, item_id: i64) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|_| "Database lock poisoned".to_string())?;
        conn.execute("DELETE FROM media_items WHERE id = ?1", params![item_id])
            .map_err(|err| format!("Failed to delete media row: {err}"))?;
        Ok(())
    }

    pub fn update_media_path_and_name_by_path(
        &self,
        old_path: &str,
        new_path: &str,
        new_name: &str,
        new_ext: &str,
    ) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|_| "Database lock poisoned".to_string())?;
        conn.execute(
            "UPDATE media_items SET path = ?1, file_name = ?2, extension = ?3 WHERE path = ?4",
            params![new_path, new_name, new_ext, old_path],
        )
        .map_err(|err| format!("Failed to update media filename by path: {err}"))?;
        Ok(())
    }

    pub fn delete_media_row_by_path(&self, path: &str) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|_| "Database lock poisoned".to_string())?;
        conn.execute("DELETE FROM media_items WHERE path = ?1", params![path])
            .map_err(|err| format!("Failed to delete media row by path: {err}"))?;
        Ok(())
    }

    pub fn load_edit_recipe_json(&self, item_id: i64) -> Result<Option<String>, String> {
        let conn = self.conn.lock().map_err(|_| "Database lock poisoned".to_string())?;
        conn.query_row(
            "SELECT recipe_json FROM edit_recipes WHERE media_item_id = ?1",
            params![item_id],
            |row| row.get(0),
        )
        .optional()
        .map_err(|err| format!("Failed to load edit recipe: {err}"))
    }

    pub fn save_edit_recipe_json(&self, item_id: i64, json: &str) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|_| "Database lock poisoned".to_string())?;
        conn.execute(
            "INSERT INTO edit_recipes (media_item_id, recipe_json, updated_at)
             VALUES (?1, ?2, ?3)
             ON CONFLICT(media_item_id) DO UPDATE SET
                recipe_json = excluded.recipe_json,
                updated_at = excluded.updated_at",
            params![item_id, json, Utc::now().to_rfc3339()],
        )
        .map_err(|err| format!("Failed to save edit recipe: {err}"))?;
        Ok(())
    }

    pub fn delete_edit_recipe(&self, item_id: i64) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|_| "Database lock poisoned".to_string())?;
        conn.execute(
            "DELETE FROM edit_recipes WHERE media_item_id = ?1",
            params![item_id],
        )
        .map_err(|err| format!("Failed to delete edit recipe: {err}"))?;
        Ok(())
    }

    pub fn batch_set_favorite(&self, item_ids: &[i64], is_favorite: bool) -> Result<(), String> {
        if item_ids.is_empty() {
            return Ok(());
        }
        let conn = self.conn.lock().map_err(|_| "Database lock poisoned".to_string())?;
        let tx = conn
            .unchecked_transaction()
            .map_err(|err| format!("Batch favorite tx failed: {err}"))?;
        {
            let mut stmt = tx
                .prepare_cached("UPDATE media_items SET is_favorite = ?1 WHERE id = ?2")
                .map_err(|err| format!("Batch favorite prep failed: {err}"))?;
            let val = if is_favorite { 1i64 } else { 0i64 };
            for id in item_ids {
                stmt.execute(params![val, id])
                    .map_err(|err| format!("Batch favorite exec failed: {err}"))?;
            }
        }
        tx.commit().map_err(|err| format!("Batch favorite commit failed: {err}"))?;
        Ok(())
    }

    pub fn set_face_count(&self, item_id: i64, count: i64) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|_| "Database lock poisoned".to_string())?;
        conn.execute(
            "UPDATE media_items SET face_count = ?1 WHERE id = ?2",
            params![count, item_id],
        )
        .map_err(|err| format!("Failed to save face count: {err}"))?;
        Ok(())
    }

    pub fn get_people_counts(&self) -> Result<crate::database::models::PeopleCounts, String> {
        let conn = self.conn.lock().map_err(|_| "Database lock poisoned".to_string())?;
        let any_people: i64 = conn
            .query_row("SELECT COUNT(*) FROM media_items WHERE COALESCE(face_count, 0) >= 1", [], |r| r.get(0))
            .map_err(|e| e.to_string())?;
        let portraits: i64 = conn
            .query_row("SELECT COUNT(*) FROM media_items WHERE face_count = 1", [], |r| r.get(0))
            .map_err(|e| e.to_string())?;
        let groups: i64 = conn
            .query_row("SELECT COUNT(*) FROM media_items WHERE COALESCE(face_count, 0) >= 2", [], |r| r.get(0))
            .map_err(|e| e.to_string())?;
        let unscanned: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM media_items WHERE face_count IS NULL AND format_id NOT IN ('mp4','mov','mkv','webm','avi','svg')",
                [],
                |r| r.get(0),
            )
            .map_err(|e| e.to_string())?;
        Ok(crate::database::models::PeopleCounts {
            any_people,
            portraits,
            groups,
            unscanned,
        })
    }

    pub fn list_unscanned_face_items(&self) -> Result<Vec<(i64, String)>, String> {
        let conn = self.conn.lock().map_err(|_| "Database lock poisoned".to_string())?;
        let mut stmt = conn
            .prepare(
                "SELECT id, path FROM media_items
                 WHERE face_count IS NULL AND format_id NOT IN ('mp4','mov','mkv','webm','avi','svg')
                 LIMIT 1000",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |r| Ok((r.get(0)?, r.get(1)?)))
            .map_err(|e| e.to_string())?;
        rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
    }
}

#[cfg(test)]
mod tests {
    use crate::database::models::{LibraryQuery, UpsertMediaRecord};
    use crate::database::Database;

    #[test]
    fn albums_favorites_and_smart_collections_work() {
        let db = Database::open_in_memory().expect("db init");
        let folder = db.add_or_get_folder("C:/Pics", "Pics").expect("folder");
        db.upsert_media_batch(&[UpsertMediaRecord {
            folder_id: folder.id,
            path: "C:/Pics/Screenshot_2027.png".to_string(),
            file_name: "Screenshot_2027.png".to_string(),
            extension: "png".to_string(),
            format_id: "png".to_string(),
            format_label: "PNG".to_string(),
            mime_type: "image/png".to_string(),
            support_status: "supported".to_string(),
            size_bytes: 12000,
            width: Some(3840),
            height: Some(2160),
            orientation: Some(1),
            aspect_ratio: Some(16.0 / 9.0),
            date_taken: None,
            modified_at: None,
            created_at: None,
            camera_make: None,
            camera_model: None,
            lens_model: None,
            iso: None,
            aperture: None,
            shutter_speed: None,
            focal_length: None,
            gps_lat: Some(35.0116),
            gps_lon: Some(135.7681),
            color_space: Some("RGBA".to_string()),
            bit_depth: Some(8),
            has_alpha: true,
            thumb_key: "ss01".to_string(),
        }])
        .expect("upsert");

        let all = db.query_items(&LibraryQuery::default()).expect("query");
        let item_id = all.items[0].id;

        assert!(db.set_favorite(item_id, true).expect("fav"));
        let favs = db
            .query_items(&LibraryQuery {
                favorites_only: Some(true),
                ..Default::default()
            })
            .expect("fav query");
        assert_eq!(favs.total, 1);

        let album = db.create_album("Kyoto").expect("album");
        db.add_items_to_album(album.id, &[item_id]).expect("add to album");
        let in_album = db
            .query_items(&LibraryQuery {
                album_id: Some(album.id),
                ..Default::default()
            })
            .expect("album query");
        assert_eq!(in_album.total, 1);

        let counts = db.get_smart_collection_counts().expect("smart counts");
        assert_eq!(counts.large_images, 1);
        assert_eq!(counts.screenshots, 1);
        assert_eq!(counts.geotagged, 1);
    }
}
