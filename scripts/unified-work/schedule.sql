-- Infrastructure cadence only. Business reminder intervals remain per assignment.
-- Run after the matching application release is READY. Does not replace KPI jobs.
CREATE EXTENSION IF NOT EXISTS pg_cron;
SELECT cron.schedule('localalike-work-monitor','*/5 * * * *','select work_runtime.monitor_work();');
