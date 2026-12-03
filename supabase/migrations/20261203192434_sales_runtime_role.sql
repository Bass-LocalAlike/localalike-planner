create role localalike_sales_server nologin nosuperuser nocreatedb nocreaterole noinherit nobypassrls;
grant usage on schema sales_runtime to localalike_sales_server;
grant select on sales_runtime.datasets,sales_runtime.table_definitions,sales_runtime.records,sales_runtime.write_receipts to localalike_sales_server;
grant update(properties) on sales_runtime.datasets to localalike_sales_server;
grant insert,update on sales_runtime.records to localalike_sales_server;
grant insert on sales_runtime.write_receipts to localalike_sales_server;
create policy server_datasets on sales_runtime.datasets to localalike_sales_server using(id in ('preview','rehearsal','live')) with check(id in ('preview','rehearsal','live'));
create policy server_definitions on sales_runtime.table_definitions for select to localalike_sales_server using(dataset_id in ('preview','rehearsal','live'));
create policy server_records on sales_runtime.records to localalike_sales_server using(dataset_id in ('preview','rehearsal','live')) with check(dataset_id in ('preview','rehearsal','live'));
create policy server_receipts on sales_runtime.write_receipts to localalike_sales_server using(dataset_id in ('preview','rehearsal','live')) with check(dataset_id in ('preview','rehearsal','live'));
-- Login is provisioned separately with a random secret in managed server settings.
-- This role cannot access the immutable native archive or change readiness/write gates.
