-- RUN on 26 Dec 2026, including the optional sales_private part: every count below read back as 0. Do not run again.
-- Retire the old Sales pipeline data. PERMANENT: there is no undo. Not a migration; run once by hand.
-- BEFORE RUNNING: in the Planner, open Sales Performance and Itinerary and use "Copy ... from the old store" on each,
-- so sales targets and itinerary requests (with their history) are kept in D1. They are deleted below otherwise.
-- Decided by the project owner on 2026-12-25 ("Delete permanently"; their own backup exists). The Planner's Sales
-- list now runs on the website's own records (D1), and nothing writes to these tables any more.
--
-- Who can run it: a Supabase admin of project regbofzmeqfwmbpjjjsj (SQL editor). The Planner's own database login
-- (localalike_sales_server) deliberately has no DELETE right, so the Planner cannot do this itself.
--
-- What it deletes: every row in sales_runtime.records (SALES PIPELINE, CUSTOMERS, CONTACTS, SETTINGS, TARGETS,
-- STATUS EVENTS, MONTH-END SNAPSHOTS, INVOICES, PAYMENTS, ITINERARY BOARD, TOUR OPERATIONS, TASKS & FOLLOWUPS and
-- the AI tables) and sales_runtime.write_receipts, for all datasets. Table definitions stay, so the remaining
-- Operations and Finance pages open empty instead of failing.
-- What it keeps: the import snapshot in sales_private (the documented migration archive) and the original Google
-- Sheet. Removing the snapshot is a separate decision; see the end of this file.

-- Step 1, read only: see what will go. Note the total.
select dataset_id, table_name, count(*) as rows
from sales_runtime.records group by rollup(dataset_id, table_name) order by dataset_id nulls last, table_name nulls last;
select count(*) as write_receipts from sales_runtime.write_receipts;

-- Step 2: put the Step 1 records total in place of 0 below, then run the whole block. It stops, deleting nothing,
-- if the total has changed since Step 1.
begin;
do $$
declare expected bigint := 0;  -- <- the records total from Step 1
declare actual bigint;
begin
  select count(*) into actual from sales_runtime.records;
  if expected <> actual then raise exception 'Expected % records but found %; nothing was deleted', expected, actual; end if;
end $$;
delete from sales_runtime.records;
delete from sales_runtime.write_receipts;
select (select count(*) from sales_runtime.records) as records_left, (select count(*) from sales_runtime.write_receipts) as receipts_left;
commit;

-- Optional, separate decision: the import snapshot of the original Sheet (sales_private). Only if the owner also
-- wants the archive copy gone. Uncomment and run on its own.
-- begin;
-- delete from sales_private.source_rows;
-- delete from sales_private.source_tables;
-- delete from sales_private.reconciliation_reports;
-- update sales_runtime.datasets set source_run_id = null;
-- delete from sales_private.import_runs;
-- commit;
