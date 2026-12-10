-- Additive private presentation settings. Never interpreted as an access grant.
ALTER TABLE collaboration_runtime.grants ADD COLUMN IF NOT EXISTS view_settings jsonb NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(view_settings)='object');
