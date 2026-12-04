-- Original execution rows are not rewritten or copied.
CREATE TABLE IF NOT EXISTS work_runtime.ownership_records (
 ref text PRIMARY KEY, dataset_id text NOT NULL, system text NOT NULL, source_table text NOT NULL, source_id text NOT NULL,
 revision integer NOT NULL CHECK(revision>0), payload jsonb NOT NULL, updated_at text NOT NULL,
 UNIQUE(dataset_id,system,source_table,source_id)
);
CREATE TABLE IF NOT EXISTS work_runtime.ownership_events (
 id text PRIMARY KEY, ref text NOT NULL REFERENCES work_runtime.ownership_records(ref), actor text NOT NULL,
 action text NOT NULL, request_id text NOT NULL, fingerprint text NOT NULL, happened_at text NOT NULL, details jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS ownership_events_ref ON work_runtime.ownership_events(ref,happened_at);
CREATE INDEX IF NOT EXISTS ownership_original_assigner ON work_runtime.ownership_records((payload->>'originalAssigner'));
ALTER TABLE work_runtime.ownership_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE work_runtime.ownership_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON work_runtime.ownership_records,work_runtime.ownership_events FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON work_runtime.ownership_records TO localalike_sales_server;
GRANT SELECT,INSERT ON work_runtime.ownership_events TO localalike_sales_server;
CREATE POLICY server_ownership ON work_runtime.ownership_records TO localalike_sales_server USING(true) WITH CHECK(true);
CREATE POLICY server_ownership ON work_runtime.ownership_events TO localalike_sales_server USING(true) WITH CHECK(true);
