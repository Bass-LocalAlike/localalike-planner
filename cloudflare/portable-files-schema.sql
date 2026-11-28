-- Candidate for the copied target database only. Never run against source DB.
-- Required before enabling the private Blob compatibility adapter.
CREATE TABLE IF NOT EXISTS portable_files (
 key TEXT PRIMARY KEY NOT NULL,
 blob_url TEXT NOT NULL UNIQUE,
 size INTEGER NOT NULL,
 content_type TEXT NOT NULL,
 metadata_json TEXT NOT NULL
);
