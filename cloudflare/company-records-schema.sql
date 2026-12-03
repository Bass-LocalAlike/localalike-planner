-- New private company workspaces; existing operational tables are unchanged.
CREATE TABLE IF NOT EXISTS company_records (
 id TEXT PRIMARY KEY,
 module TEXT NOT NULL,
 revision INTEGER NOT NULL,
 payload TEXT NOT NULL,
 updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS company_records_module ON company_records(module,updated_at);
