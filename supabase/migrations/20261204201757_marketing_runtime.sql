create schema marketing_private;
create schema marketing_runtime;
revoke all on schema marketing_private,marketing_runtime from public,anon,authenticated;
create table marketing_private.import_runs(id text primary key, source_id text not null, source_digest text not null, manifest jsonb not null, created_at timestamptz not null default now());
create table marketing_private.source_chunks(import_id text not null references marketing_private.import_runs(id), table_name text not null, first_row integer not null, sha256 text not null, gzip_payload bytea not null, primary key(import_id,table_name,first_row));
create table marketing_runtime.datasets(id text primary key,ready boolean not null default false,writes_enabled boolean not null default false,properties jsonb not null default '{}',source_digest text not null,updated_at timestamptz not null default now());
create table marketing_runtime.table_definitions(dataset_id text not null references marketing_runtime.datasets(id),table_name text not null,definition jsonb not null,primary key(dataset_id,table_name));
create table marketing_runtime.records(dataset_id text not null,table_name text not null,source_position integer not null check(source_position>=0),record_id text not null default '',cell_values jsonb not null,revision bigint not null default 0,primary key(dataset_id,table_name,source_position),foreign key(dataset_id,table_name) references marketing_runtime.table_definitions(dataset_id,table_name));
create index marketing_record_id on marketing_runtime.records(dataset_id,table_name,record_id);
create table marketing_runtime.receipts(dataset_id text not null references marketing_runtime.datasets(id),request_id text not null,actor text not null,fingerprint text not null,result jsonb not null,created_at timestamptz not null default now(),primary key(dataset_id,request_id));
create table marketing_runtime.audit(id bigint generated always as identity primary key,dataset_id text not null,request_id text,actor text not null,action text not null,changes jsonb not null,created_at timestamptz not null default now());
create table marketing_runtime.journal_heads(task text primary key,revision bigint not null,base_hash text not null,metadata text not null,event_hashes text not null);
create table marketing_runtime.journal_events(task text not null,event_hash text not null,payload text not null,primary key(task,event_hash));
create table marketing_runtime.journal_receipts(request text primary key,task text not null,actor text not null,fingerprint text not null,revision bigint not null,metadata text not null,event_hashes text not null);
create table marketing_runtime.reminder_drafts(id text primary key,actor text not null,task text not null,binding text not null,payload jsonb not null,expires_at timestamptz not null);
create table marketing_runtime.reminder_outbox(request_id text primary key,actor text not null,task text not null,fingerprint text not null,state text not null check(state in ('prepared','sending','sent','unknown','failed')),payload jsonb not null,created_at timestamptz not null default now(),sent_at timestamptz);
-- Only the existing server login is allowed; page/record restrictions remain in
-- authenticated application routes and the migrated business contract.
grant usage on schema marketing_runtime to localalike_sales_server;
grant select on marketing_runtime.datasets to localalike_sales_server;
grant update(properties,updated_at) on marketing_runtime.datasets to localalike_sales_server;
grant select,insert,update on marketing_runtime.table_definitions,marketing_runtime.records,marketing_runtime.receipts,marketing_runtime.journal_heads,marketing_runtime.journal_events,marketing_runtime.journal_receipts,marketing_runtime.reminder_drafts,marketing_runtime.reminder_outbox to localalike_sales_server;
grant select,insert on marketing_runtime.audit to localalike_sales_server;
grant usage on sequence marketing_runtime.audit_id_seq to localalike_sales_server;
do $$ declare t record; begin for t in select tablename,schemaname from pg_tables where schemaname in ('marketing_private','marketing_runtime') loop execute format('alter table %I.%I enable row level security',t.schemaname,t.tablename);if t.schemaname='marketing_runtime' then execute format('create policy server_access on %I.%I to localalike_sales_server using(true) with check(true)',t.schemaname,t.tablename);end if;end loop;end $$;
