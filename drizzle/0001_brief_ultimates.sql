CREATE TABLE `meta_connections` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`connected_by` text NOT NULL,
	`encrypted_token` text NOT NULL,
	`token_type` text NOT NULL,
	`expires_at` text,
	`assets_json` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `meta_settings` (
	`key` text PRIMARY KEY NOT NULL,
	`encrypted_value` text NOT NULL,
	`updated_by` text NOT NULL,
	`updated_at` text NOT NULL
);
