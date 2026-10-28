CREATE TABLE `idea_boards` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`description` text NOT NULL,
	`owner` text NOT NULL,
	`groups_json` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `idea_conversions` (
	`idea_id` text PRIMARY KEY NOT NULL,
	`request_id` text NOT NULL,
	`status` text NOT NULL,
	`content_id` text
);
--> statement-breakpoint
CREATE TABLE `idea_positions` (
	`id` text PRIMARY KEY NOT NULL,
	`board_id` text NOT NULL,
	`idea_id` text NOT NULL,
	`x` integer NOT NULL,
	`y` integer NOT NULL,
	`version` integer DEFAULT 1 NOT NULL
);
