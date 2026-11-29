-- Target only. Never run against the source.
CREATE TABLE IF NOT EXISTS portable_scheduler_receipts (
 id TEXT PRIMARY KEY NOT NULL,
 status TEXT NOT NULL,
 lease_until INTEGER NOT NULL,
 result_json TEXT NOT NULL
);
