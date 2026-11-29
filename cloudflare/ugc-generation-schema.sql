CREATE TABLE IF NOT EXISTS ugc_generation_jobs (
 collaboration_id TEXT PRIMARY KEY,
 request_id TEXT NOT NULL UNIQUE,
 encrypted_job TEXT NOT NULL,
 lease_id TEXT,
 lease_until INTEGER NOT NULL DEFAULT 0,
 updated_at TEXT NOT NULL
);
