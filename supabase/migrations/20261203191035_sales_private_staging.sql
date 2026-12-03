-- Migration preparation only. These are snapshots, not live business tables.
create schema sales_private;
revoke all on schema sales_private from public, anon, authenticated, service_role;
alter default privileges for role postgres in schema sales_private revoke all on tables from public, anon, authenticated, service_role;
alter default privileges for role postgres in schema sales_private revoke all on sequences from public, anon, authenticated, service_role;
alter default privileges for role postgres in schema sales_private revoke execute on functions from public, anon, authenticated, service_role;

create table sales_private.import_runs (
  id uuid primary key default gen_random_uuid(),
  source_identity text not null check (length(btrim(source_identity)) > 0),
  source_captured_at timestamptz not null,
  snapshot_sha256 text not null check (snapshot_sha256 ~ '^[0-9a-f]{64}$'),
  manifest jsonb not null check (jsonb_typeof(manifest) = 'object'),
  status text not null default 'staged' check (status in ('staged','rejected','validated')),
  created_at timestamptz not null default now(),
  unique(source_identity, snapshot_sha256)
);
create table sales_private.source_tables (
  run_id uuid not null references sales_private.import_runs(id),
  table_name text not null check (length(btrim(table_name)) > 0),
  headers jsonb not null check (jsonb_typeof(headers) = 'array'),
  source_row_count integer not null check (source_row_count >= 0),
  primary key(run_id, table_name)
);
create table sales_private.source_rows (
  run_id uuid not null,
  table_name text not null,
  source_position integer not null check (source_position >= 0),
  source_id text,
  source_version text,
  raw_record jsonb not null check (jsonb_typeof(raw_record) = 'object'),
  primary key(run_id, table_name, source_position),
  foreign key(run_id, table_name) references sales_private.source_tables(run_id, table_name)
);
-- Deliberately non-unique: duplicate source IDs must be retained for quarantine/audit.
create index source_rows_identity_idx on sales_private.source_rows(run_id, table_name, source_id);
create table sales_private.reconciliation_reports (
  run_id uuid not null references sales_private.import_runs(id),
  checker_version text not null,
  report jsonb not null check (jsonb_typeof(report) = 'object'),
  passed boolean not null,
  created_at timestamptz not null default now(),
  primary key(run_id, checker_version)
);

alter table sales_private.import_runs enable row level security;
alter table sales_private.source_tables enable row level security;
alter table sales_private.source_rows enable row level security;
alter table sales_private.reconciliation_reports enable row level security;
revoke all on all tables in schema sales_private from public, anon, authenticated, service_role;
revoke all on all sequences in schema sales_private from public, anon, authenticated, service_role;
revoke all on all functions in schema sales_private from public, anon, authenticated, service_role;
comment on schema sales_private is 'Private sales migration staging. No browser/API grants. Sheets remains authoritative until separately verified cutover.';
