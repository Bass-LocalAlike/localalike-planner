-- Existing links remain published. New multi-request creations are private until complete.
ALTER TABLE collaboration_runtime.grants ADD COLUMN IF NOT EXISTS published boolean NOT NULL DEFAULT true;
ALTER TABLE collaboration_runtime.grants ADD COLUMN IF NOT EXISTS expected_items bigint;
ALTER TABLE collaboration_runtime.grants ADD COLUMN IF NOT EXISTS staged_items bigint NOT NULL DEFAULT 0;
ALTER TABLE collaboration_runtime.grants ADD COLUMN IF NOT EXISTS selection_hash text;
CREATE TABLE IF NOT EXISTS collaboration_runtime.creation_batches(
 grant_id text NOT NULL REFERENCES collaboration_runtime.grants(id),
 batch_offset bigint NOT NULL CHECK(batch_offset>=0),
 fingerprint text NOT NULL,
 request_items jsonb NOT NULL CHECK(jsonb_typeof(request_items)='array'),
 PRIMARY KEY(grant_id,batch_offset)
);
ALTER TABLE collaboration_runtime.creation_batches ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON collaboration_runtime.creation_batches FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT ON collaboration_runtime.creation_batches TO localalike_sales_server;

DROP POLICY IF EXISTS server_only ON collaboration_runtime.creation_batches;
CREATE POLICY server_only ON collaboration_runtime.creation_batches TO localalike_sales_server USING(true) WITH CHECK(true);
