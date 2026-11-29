-- Schema-only preparation. DO NOT run against either live database.
-- Runtime-created table observed in source DB and lib/save-receipts.ts.
CREATE TABLE IF NOT EXISTS dashboard_save_receipts (
 request_key TEXT PRIMARY KEY,
 request_hash TEXT NOT NULL,
 status TEXT NOT NULL,
 encrypted_result TEXT,
 created_at TEXT NOT NULL
);
-- Exact native source SQL export still required for indexes, sqlite_sequence,
-- migration journal, foreign keys and any schema not exposed by the connector.
