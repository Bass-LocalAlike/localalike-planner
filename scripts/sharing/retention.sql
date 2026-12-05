-- Run as the existing scheduler owner, never via a public endpoint.
-- Only expired credentials and rate buckets are removed; original records and journals are untouched.
DELETE FROM collaboration_runtime.delivery_outbox WHERE id IN (SELECT id FROM collaboration_runtime.challenges WHERE expires_at<now()-interval '1 day');
DELETE FROM collaboration_runtime.challenges WHERE expires_at<now()-interval '1 day';
DELETE FROM collaboration_runtime.sessions WHERE expires_at<now()-interval '1 day';
DELETE FROM collaboration_runtime.rate_limits WHERE updated_at<now()-interval '2 days';
UPDATE collaboration_runtime.grants SET encrypted_token='' WHERE expires_at<now()-interval '30 days' AND encrypted_token<>'';
