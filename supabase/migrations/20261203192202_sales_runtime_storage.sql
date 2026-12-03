-- Server-only relational storage for the existing Sales Master field contract.
create schema sales_runtime;
revoke all on schema sales_runtime from public,anon,authenticated,service_role;
create table sales_runtime.datasets(
 id text primary key,
 source_run_id uuid references sales_private.import_runs(id),
 ready boolean not null default false,
 writes_enabled boolean not null default false,
 properties jsonb not null default '{}'::jsonb check(jsonb_typeof(properties)='object'),
 created_at timestamptz not null default now()
);
create table sales_runtime.table_definitions(
 dataset_id text not null references sales_runtime.datasets(id),
 table_name text not null,
 definition jsonb not null check(jsonb_typeof(definition)='object'),
 primary key(dataset_id,table_name)
);
create table sales_runtime.records(
 dataset_id text not null,
 table_name text not null,
 source_position integer not null check(source_position>=0),
 record_id text not null,
 cell_values jsonb not null check(jsonb_typeof(cell_values)='array'),
 primary key(dataset_id,table_name,source_position),
 foreign key(dataset_id,table_name) references sales_runtime.table_definitions(dataset_id,table_name)
);
create index records_identity_idx on sales_runtime.records(dataset_id,table_name,record_id);
create unique index records_unique_entity_idx on sales_runtime.records(dataset_id,table_name,record_id)
 where record_id<>'' and table_name in ('SALES PIPELINE','CUSTOMERS','CONTACTS','ITINERARY BOARD','TOUR OPERATIONS','TASKS & FOLLOWUPS','INVOICES','PAYMENTS','STATUS EVENTS','AI RECOMMENDATIONS','AI REVISIONS','AI ACTION LOG','AI RULES');
create table sales_runtime.write_receipts(
 dataset_id text not null references sales_runtime.datasets(id),
 request_id text not null,
 actor text not null,
 fingerprint text not null,
 result jsonb not null,
 created_at timestamptz not null default now(),
 primary key(dataset_id,request_id)
);
alter table sales_runtime.datasets enable row level security;
alter table sales_runtime.table_definitions enable row level security;
alter table sales_runtime.records enable row level security;
alter table sales_runtime.write_receipts enable row level security;
revoke all on all tables in schema sales_runtime from public,anon,authenticated,service_role;
alter default privileges for role postgres in schema sales_runtime revoke all on tables from public,anon,authenticated,service_role;
alter default privileges for role postgres in schema sales_runtime revoke execute on functions from public,anon,authenticated,service_role;
