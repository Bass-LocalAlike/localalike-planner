CREATE TABLE `ugc_record_links` (
	`id` text PRIMARY KEY NOT NULL,
	`collaboration_id` text NOT NULL,
	`source` text NOT NULL,
	`record_id` text NOT NULL,
	`created_by` text NOT NULL,
	`created_at` text NOT NULL
);
