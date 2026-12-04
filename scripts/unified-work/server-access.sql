-- Existing server credential only. Browser roles remain denied; API source ACLs apply.
GRANT SELECT,INSERT,UPDATE ON work_runtime.work_refs,work_runtime.work_followups,work_runtime.work_notices TO localalike_sales_server;
GRANT SELECT,INSERT ON work_runtime.work_duty_receipts,work_runtime.work_duty_events TO localalike_sales_server;
DO $$ DECLARE tab text; BEGIN
 FOREACH tab IN ARRAY ARRAY['work_refs','work_followups','work_notices','work_duty_receipts','work_duty_events'] LOOP
  IF NOT EXISTS(SELECT 1 FROM pg_policies WHERE schemaname='work_runtime' AND tablename=tab AND policyname='server_work') THEN
   EXECUTE format('CREATE POLICY server_work ON work_runtime.%I TO localalike_sales_server USING (true) WITH CHECK (true)',tab);
  END IF;
 END LOOP;
END $$;
