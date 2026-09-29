CREATE TABLE `tracked_link_clicks` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`link_id` integer NOT NULL,
	`visitor_hash` text NOT NULL,
	`referrer` text,
	`clicked_at` text NOT NULL,
	FOREIGN KEY (`link_id`) REFERENCES `tracked_links`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `tracked_links` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`slug` text NOT NULL,
	`destination_url` text NOT NULL,
	`utm_source` text NOT NULL,
	`utm_medium` text NOT NULL,
	`utm_campaign` text NOT NULL,
	`utm_content` text NOT NULL,
	`utm_term` text,
	`planner_row` integer,
	`campaign` text,
	`content` text,
	`channel` text,
	`active` integer DEFAULT true NOT NULL,
	`created_by` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `tracked_links_slug_unique` ON `tracked_links` (`slug`);