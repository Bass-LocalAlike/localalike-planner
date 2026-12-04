-- Additive only: no existing record, ID, journal or role is changed.
CREATE TABLE IF NOT EXISTS work_runtime.work_refs (
 ref text PRIMARY KEY, source_json text NOT NULL,
 task_id text REFERENCES work_runtime.tasks(id),
 request_id text REFERENCES work_runtime.assignment_requests(id),
 created_at text NOT NULL
);
CREATE TABLE IF NOT EXISTS work_runtime.work_followups (
 id text PRIMARY KEY, ref text NOT NULL REFERENCES work_runtime.work_refs(ref),
 owner text NOT NULL, revision integer NOT NULL CHECK(revision>0),
 status text NOT NULL CHECK(status IN ('active','paused','completed','removed','closed')),
 next_at text NOT NULL DEFAULT '', payload text NOT NULL,
 updated_at text NOT NULL, UNIQUE(ref,owner)
);
CREATE INDEX IF NOT EXISTS work_followups_owner ON work_runtime.work_followups(owner,status,next_at);
CREATE INDEX IF NOT EXISTS work_followups_due ON work_runtime.work_followups(next_at) WHERE status='active' AND next_at<>'';
CREATE TABLE IF NOT EXISTS work_runtime.work_duty_receipts (
 mutation text PRIMARY KEY, actor text NOT NULL, fingerprint text NOT NULL, entity text NOT NULL,
 revision integer NOT NULL, recorded_at text NOT NULL
);
CREATE TABLE IF NOT EXISTS work_runtime.work_duty_events (
 mutation text PRIMARY KEY REFERENCES work_runtime.work_duty_receipts(mutation),
 ref text NOT NULL REFERENCES work_runtime.work_refs(ref), owner text NOT NULL,
 action text NOT NULL, details_json text NOT NULL, recorded_at text NOT NULL
);
CREATE INDEX IF NOT EXISTS work_duty_events_owner ON work_runtime.work_duty_events(owner,ref,recorded_at);
CREATE TABLE IF NOT EXISTS work_runtime.work_notices (
 id text PRIMARY KEY, recipient text NOT NULL, ref text NOT NULL REFERENCES work_runtime.work_refs(ref),
 kind text NOT NULL, due_at text NOT NULL, read_at text NOT NULL DEFAULT '', created_at text NOT NULL
);
CREATE INDEX IF NOT EXISTS work_notices_recipient ON work_runtime.work_notices(recipient,read_at,created_at);
ALTER TABLE work_runtime.work_refs ENABLE ROW LEVEL SECURITY;
ALTER TABLE work_runtime.work_followups ENABLE ROW LEVEL SECURITY;
ALTER TABLE work_runtime.work_duty_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE work_runtime.work_duty_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE work_runtime.work_notices ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON work_runtime.work_refs,work_runtime.work_followups,work_runtime.work_duty_receipts,work_runtime.work_duty_events,work_runtime.work_notices FROM PUBLIC,anon,authenticated;
ALTER TABLE work_runtime.tasks ADD COLUMN IF NOT EXISTS reviewer text NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS tasks_reviewer ON work_runtime.tasks(reviewer,status,updated_at);
ALTER TABLE work_runtime.assignment_requests ADD COLUMN IF NOT EXISTS direct_owner text NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS assignment_requests_direct ON work_runtime.assignment_requests(direct_owner,state,updated_at);
ALTER TABLE work_runtime.work_notices ADD COLUMN IF NOT EXISTS route_department text NOT NULL DEFAULT '';
