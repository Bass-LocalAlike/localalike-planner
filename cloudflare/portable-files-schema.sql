-- Candidate for the copied target database only. Never run against source DB.
-- Required before enabling the private Blob compatibility adapter.
CREATE TABLE IF NOT EXISTS portable_files (
 key TEXT PRIMARY KEY NOT NULL,
 blob_url TEXT NOT NULL UNIQUE,
 size INTEGER NOT NULL,
 content_type TEXT NOT NULL,
 metadata_json TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS portable_uploads (
 id TEXT PRIMARY KEY NOT NULL, object_key TEXT NOT NULL UNIQUE,
 kind TEXT NOT NULL, scope TEXT NOT NULL, actor TEXT NOT NULL,
 record_id TEXT NOT NULL, size INTEGER NOT NULL, content_type TEXT NOT NULL,
 name TEXT NOT NULL, expires_at INTEGER NOT NULL, completed INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS portable_uploads_scope ON portable_uploads(kind,scope);
CREATE INDEX IF NOT EXISTS portable_uploads_actor ON portable_uploads(actor);
