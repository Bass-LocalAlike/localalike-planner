-- Additive external-review state. Original source rows and employee permissions are untouched.
CREATE TABLE collaboration_runtime.reviews(id text PRIMARY KEY,grant_id text NOT NULL REFERENCES collaboration_runtime.grants(id),item_id text NOT NULL REFERENCES collaboration_runtime.items(id),issuer text NOT NULL,owner text NOT NULL,revision integer NOT NULL DEFAULT 1,payload jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX collaboration_reviews_people ON collaboration_runtime.reviews(owner,issuer,updated_at);
CREATE INDEX collaboration_reviews_item ON collaboration_runtime.reviews(item_id,updated_at);
CREATE TABLE collaboration_runtime.review_rounds(id text PRIMARY KEY,review_id text NOT NULL REFERENCES collaboration_runtime.reviews(id),number integer NOT NULL,version text NOT NULL,submitted_by text NOT NULL,submitted_at timestamptz NOT NULL DEFAULT now(),payload jsonb NOT NULL,UNIQUE(review_id,number));
CREATE TABLE collaboration_runtime.review_decisions(id text PRIMARY KEY,review_id text NOT NULL REFERENCES collaboration_runtime.reviews(id),round_id text NOT NULL REFERENCES collaboration_runtime.review_rounds(id),actor text NOT NULL,decision text NOT NULL,payload jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(round_id,actor));
CREATE TABLE collaboration_runtime.review_messages(id text PRIMARY KEY,review_id text NOT NULL REFERENCES collaboration_runtime.reviews(id),round_id text NOT NULL REFERENCES collaboration_runtime.review_rounds(id),root_id text NOT NULL,author text NOT NULL,audience text NOT NULL CHECK(audience IN ('internal','external')),action text NOT NULL CHECK(action IN ('create','edit','delete')),payload jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX collaboration_review_messages_thread ON collaboration_runtime.review_messages(review_id,created_at,id);
CREATE TABLE collaboration_runtime.review_files(id text PRIMARY KEY,review_id text NOT NULL REFERENCES collaboration_runtime.reviews(id),round_id text NOT NULL REFERENCES collaboration_runtime.review_rounds(id),actor text NOT NULL,storage_key text NOT NULL,digest text NOT NULL,name text NOT NULL,content_type text NOT NULL,size integer NOT NULL CHECK(size>0 AND size<=3145728),created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE collaboration_runtime.review_receipts(actor text NOT NULL,request_id text NOT NULL,fingerprint text NOT NULL,result jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(actor,request_id));
CREATE TABLE collaboration_runtime.review_notices(id text PRIMARY KEY,review_id text NOT NULL REFERENCES collaboration_runtime.reviews(id),recipient text NOT NULL,kind text NOT NULL,payload jsonb NOT NULL,read_at text NOT NULL DEFAULT '',created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX collaboration_review_notices_recipient ON collaboration_runtime.review_notices(recipient,created_at);
CREATE TABLE collaboration_runtime.review_preferences(actor text PRIMARY KEY,enabled boolean NOT NULL DEFAULT true);
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['reviews','review_rounds','review_decisions','review_messages','review_files','review_receipts','review_notices','review_preferences'] LOOP
 EXECUTE format('ALTER TABLE collaboration_runtime.%I ENABLE ROW LEVEL SECURITY',t);
 EXECUTE format('REVOKE ALL ON collaboration_runtime.%I FROM PUBLIC,anon,authenticated',t);
 EXECUTE format('GRANT SELECT,INSERT ON collaboration_runtime.%I TO localalike_sales_server',t);
 IF t IN ('reviews','review_notices','review_preferences') THEN EXECUTE format('GRANT UPDATE ON collaboration_runtime.%I TO localalike_sales_server',t); END IF;
 EXECUTE format('CREATE POLICY server_only ON collaboration_runtime.%I TO localalike_sales_server USING (true) WITH CHECK (true)',t);
 END LOOP;
END $$;
