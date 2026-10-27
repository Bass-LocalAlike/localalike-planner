CREATE TABLE `ugc_deliverable_drafts` (
	`collaboration_id` text PRIMARY KEY NOT NULL,
	`items_json` text NOT NULL,
	`updated_by` text NOT NULL,
	`updated_at` text NOT NULL
);
