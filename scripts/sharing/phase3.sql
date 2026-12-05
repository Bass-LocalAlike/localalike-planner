-- Ephemeral credential housekeeping only. Source records and collaboration journals are retained.
ALTER TABLE collaboration_runtime.rate_limits ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
CREATE INDEX IF NOT EXISTS collaboration_rate_updated ON collaboration_runtime.rate_limits(updated_at);
CREATE INDEX IF NOT EXISTS collaboration_items_source ON collaboration_runtime.items(record_type,record_id);
CREATE INDEX IF NOT EXISTS collaboration_grant_recipients ON collaboration_runtime.grants USING gin(recipients jsonb_path_ops);
-- Existing items/snapshots remain immutable. Grants already permit server-side updates.
