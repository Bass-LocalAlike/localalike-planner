-- Additive, private infrastructure only. No source records, grants or guests seeded.
CREATE SCHEMA IF NOT EXISTS collaboration_runtime;
REVOKE ALL ON SCHEMA collaboration_runtime FROM PUBLIC,anon,authenticated;
GRANT USAGE ON SCHEMA collaboration_runtime TO localalike_sales_server;
CREATE TABLE collaboration_runtime.control(id text PRIMARY KEY CHECK(id='live'),enabled boolean NOT NULL DEFAULT false);
INSERT INTO collaboration_runtime.control VALUES('live',false);
CREATE TABLE collaboration_runtime.grants(
 id text PRIMARY KEY, token_hash text NOT NULL UNIQUE CHECK(length(token_hash)=64), issuer text NOT NULL,
 audience text NOT NULL CHECK(audience IN ('recipients','link')), recipients jsonb NOT NULL,
 capabilities jsonb NOT NULL, expires_at timestamptz NOT NULL, revoked_at timestamptz,
 revision integer NOT NULL DEFAULT 1 CHECK(revision>0), created_at timestamptz NOT NULL DEFAULT now(),
 request_id text NOT NULL, fingerprint text NOT NULL, encrypted_token text NOT NULL,UNIQUE(issuer,request_id),
 CHECK(jsonb_typeof(recipients)='array'),CHECK(jsonb_typeof(capabilities)='array')
);
CREATE TABLE collaboration_runtime.items(
 id text PRIMARY KEY,grant_id text NOT NULL REFERENCES collaboration_runtime.grants(id),
 record_type text NOT NULL,record_id text NOT NULL,fields jsonb NOT NULL,
 mode text NOT NULL CHECK(mode IN ('live','snapshot')),version text NOT NULL,
 snapshot jsonb,files jsonb NOT NULL DEFAULT '[]', UNIQUE(grant_id,record_type,record_id),
 CHECK(jsonb_typeof(fields)='array'),CHECK(jsonb_typeof(files)='array'),
 CHECK((mode='snapshot' AND snapshot IS NOT NULL AND jsonb_typeof(snapshot)='object') OR (mode='live' AND snapshot IS NULL))
);
CREATE TABLE collaboration_runtime.collaborators(email text PRIMARY KEY,disabled boolean NOT NULL DEFAULT false,verified_at timestamptz NOT NULL);
CREATE TABLE collaboration_runtime.sessions(token_hash text PRIMARY KEY,email text NOT NULL REFERENCES collaboration_runtime.collaborators(email),expires_at timestamptz NOT NULL,revoked_at timestamptz);
CREATE TABLE collaboration_runtime.challenges(id text PRIMARY KEY,grant_id text NOT NULL REFERENCES collaboration_runtime.grants(id),email text NOT NULL,secret_hash text NOT NULL,expires_at timestamptz NOT NULL,consumed_at timestamptz);
CREATE TABLE collaboration_runtime.delivery_outbox(id text PRIMARY KEY REFERENCES collaboration_runtime.challenges(id),email text NOT NULL,encrypted_payload text NOT NULL,state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','sent','cancelled')),created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE collaboration_runtime.interactions(
 id text PRIMARY KEY,item_id text NOT NULL REFERENCES collaboration_runtime.items(id),grant_id text NOT NULL REFERENCES collaboration_runtime.grants(id),
 actor text NOT NULL,kind text NOT NULL CHECK(kind IN ('comment','review','contribute','assignment')),
 version text NOT NULL,payload jsonb NOT NULL,request_id text NOT NULL,fingerprint text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(grant_id,actor,request_id)
);
CREATE TABLE collaboration_runtime.events(id text PRIMARY KEY,grant_id text,actor text NOT NULL,action text NOT NULL,outcome text NOT NULL CHECK(outcome IN ('allowed','denied')),item_id text,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE collaboration_runtime.rate_limits(key text PRIMARY KEY,window_start bigint NOT NULL,attempts integer NOT NULL CHECK(attempts>0));
CREATE INDEX collaboration_grants_expiry ON collaboration_runtime.grants(expires_at) WHERE revoked_at IS NULL;
CREATE INDEX collaboration_items_grant ON collaboration_runtime.items(grant_id);
CREATE INDEX collaboration_sessions_email ON collaboration_runtime.sessions(email);
CREATE INDEX collaboration_challenges_expiry ON collaboration_runtime.challenges(expires_at);
CREATE INDEX collaboration_interactions_item ON collaboration_runtime.interactions(item_id,created_at);
CREATE INDEX collaboration_events_grant ON collaboration_runtime.events(grant_id,created_at);
-- No Data API or browser grants. Existing server identity only; events are append-only.
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['control','grants','items','collaborators','sessions','challenges','delivery_outbox','interactions','events','rate_limits'] LOOP
  EXECUTE format('ALTER TABLE collaboration_runtime.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('REVOKE ALL ON collaboration_runtime.%I FROM PUBLIC,anon,authenticated',t);
  EXECUTE format('GRANT SELECT,INSERT ON collaboration_runtime.%I TO localalike_sales_server',t);
  IF t NOT IN ('events','interactions','items') THEN EXECUTE format('GRANT UPDATE ON collaboration_runtime.%I TO localalike_sales_server',t); END IF;
  EXECUTE format('CREATE POLICY server_only ON collaboration_runtime.%I TO localalike_sales_server USING (true) WITH CHECK (true)',t);
 END LOOP;
END $$;
