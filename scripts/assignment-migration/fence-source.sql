-- Install only after reconciliation tooling/build tests pass, immediately before
-- the production request-store switch. Original exact receipts remain readable.
-- Never remove after Supabase writes without reconciling the newer database.
CREATE TRIGGER IF NOT EXISTS assignment_supabase_writer_fence
BEFORE INSERT ON assignment_request_receipts
BEGIN
 SELECT RAISE(ABORT, 'Request storage is moving to Supabase. Retry the original save after the release.');
END;
