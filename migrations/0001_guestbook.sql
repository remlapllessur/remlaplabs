-- Remlap Labs Comments & Guestbook Schema
-- Stores text, audio, and video entries with chunked binary media in D1

CREATE TABLE IF NOT EXISTS guestbook_entries (
  id TEXT PRIMARY KEY,
  author_name TEXT NOT NULL,
  is_silly_name INTEGER NOT NULL DEFAULT 0,
  body TEXT NOT NULL DEFAULT '',
  media_type TEXT NOT NULL DEFAULT 'none' CHECK (media_type IN ('none', 'audio', 'video')),
  media_mime TEXT,
  media_size INTEGER NOT NULL DEFAULT 0,
  media_duration_ms INTEGER,
  media_chunk_count INTEGER NOT NULL DEFAULT 0,
  author_city TEXT,
  is_pinned INTEGER NOT NULL DEFAULT 0,
  is_hidden INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS guestbook_media_chunks (
  entry_id TEXT NOT NULL,
  chunk_index INTEGER NOT NULL,
  data BLOB NOT NULL,
  PRIMARY KEY (entry_id, chunk_index),
  FOREIGN KEY (entry_id) REFERENCES guestbook_entries(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_guestbook_entries_feed
  ON guestbook_entries (is_hidden, is_pinned DESC, created_at DESC);
