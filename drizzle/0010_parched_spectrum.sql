CREATE TABLE `sales_action_jobs` (
	`id` text PRIMARY KEY NOT NULL,
	`recommendation_id` text NOT NULL,
	`status` text NOT NULL,
	`approved_by` text NOT NULL,
	`approved_at` text NOT NULL,
	`execute_after` text NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`lease_until` text,
	`error` text,
	`result_id` text,
	FOREIGN KEY (`id`) REFERENCES `sales_action_revisions`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sales_one_active_job` ON `sales_action_jobs` (`recommendation_id`) WHERE "sales_action_jobs"."status" IN ('Approved','Retry','Running');--> statement-breakpoint
CREATE TABLE `sales_action_revisions` (
	`id` text PRIMARY KEY NOT NULL,
	`recommendation_id` text NOT NULL,
	`payload` text NOT NULL,
	`source_version` text NOT NULL,
	`created_by` text NOT NULL,
	`created_at` text NOT NULL
);
