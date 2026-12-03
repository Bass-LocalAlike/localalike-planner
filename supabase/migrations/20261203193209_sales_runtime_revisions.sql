alter table sales_runtime.records add column revision bigint not null default 0 check(revision>=0);
-- Unchanged imports retain their legacy versions. New edits get UTF-8 versions
-- with a monotonic revision, including edits between equally long Thai strings.
