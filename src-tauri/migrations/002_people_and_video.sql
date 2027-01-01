-- Migration 002: Add local offline face detection count column for People grouping.
ALTER TABLE media_items ADD COLUMN face_count INTEGER;
CREATE INDEX IF NOT EXISTS idx_media_face_count ON media_items(face_count);
