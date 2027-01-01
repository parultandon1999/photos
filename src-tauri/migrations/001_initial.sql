-- Photos SQLite Schema — Migration 001 (Initial Library & Future Organization Tables)

CREATE TABLE IF NOT EXISTS schema_migrations (
    version INTEGER PRIMARY KEY,
    applied_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS folders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    path TEXT NOT NULL UNIQUE,
    label TEXT NOT NULL,
    added_at TEXT NOT NULL,
    last_scanned_at TEXT
);

CREATE TABLE IF NOT EXISTS media_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    folder_id INTEGER NOT NULL,
    path TEXT NOT NULL UNIQUE,
    file_name TEXT NOT NULL,
    extension TEXT NOT NULL,
    format_id TEXT NOT NULL,
    format_label TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    support_status TEXT NOT NULL,
    size_bytes INTEGER NOT NULL,
    width INTEGER,
    height INTEGER,
    orientation INTEGER,
    aspect_ratio REAL,
    date_taken TEXT,
    modified_at TEXT,
    created_at TEXT,
    added_at TEXT NOT NULL,
    camera_make TEXT,
    camera_model TEXT,
    lens_model TEXT,
    iso INTEGER,
    aperture TEXT,
    shutter_speed TEXT,
    focal_length TEXT,
    gps_lat REAL,
    gps_lon REAL,
    color_space TEXT,
    bit_depth INTEGER,
    has_alpha INTEGER NOT NULL DEFAULT 0,
    is_favorite INTEGER NOT NULL DEFAULT 0,
    thumb_key TEXT,
    indexed_at TEXT NOT NULL,
    FOREIGN KEY (folder_id) REFERENCES folders(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_media_folder_id ON media_items(folder_id);
CREATE INDEX IF NOT EXISTS idx_media_date_taken ON media_items(date_taken);
CREATE INDEX IF NOT EXISTS idx_media_modified_at ON media_items(modified_at);
CREATE INDEX IF NOT EXISTS idx_media_file_name ON media_items(file_name COLLATE NOCASE);
CREATE INDEX IF NOT EXISTS idx_media_size_bytes ON media_items(size_bytes);
CREATE INDEX IF NOT EXISTS idx_media_format_id ON media_items(format_id);
CREATE INDEX IF NOT EXISTS idx_media_favorite ON media_items(is_favorite);
CREATE INDEX IF NOT EXISTS idx_media_pixels ON media_items(width, height);

-- Prepared tables for Phase 4 (Albums) and Phase 5 (Non-destructive edits)
CREATE TABLE IF NOT EXISTS albums (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    cover_item_id INTEGER,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (cover_item_id) REFERENCES media_items(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS album_items (
    album_id INTEGER NOT NULL,
    media_item_id INTEGER NOT NULL,
    added_at TEXT NOT NULL,
    PRIMARY KEY (album_id, media_item_id),
    FOREIGN KEY (album_id) REFERENCES albums(id) ON DELETE CASCADE,
    FOREIGN KEY (media_item_id) REFERENCES media_items(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS edit_recipes (
    media_item_id INTEGER PRIMARY KEY,
    recipe_json TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (media_item_id) REFERENCES media_items(id) ON DELETE CASCADE
);
