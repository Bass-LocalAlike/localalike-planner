-- Monotonic cross-comment/decision ordering avoids timestamp precision ambiguity.
CREATE SEQUENCE collaboration_runtime.review_order;
REVOKE ALL ON SEQUENCE collaboration_runtime.review_order FROM PUBLIC,anon,authenticated;
GRANT USAGE,SELECT ON SEQUENCE collaboration_runtime.review_order TO localalike_sales_server;
ALTER TABLE collaboration_runtime.review_messages ADD COLUMN event_order bigint NOT NULL DEFAULT nextval('collaboration_runtime.review_order');
ALTER TABLE collaboration_runtime.review_decisions ADD COLUMN event_order bigint NOT NULL DEFAULT nextval('collaboration_runtime.review_order');
