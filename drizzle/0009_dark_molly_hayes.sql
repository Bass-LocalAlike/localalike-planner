CREATE TABLE `idea_scenes` (
	`board_id` text PRIMARY KEY NOT NULL,
	`scene_json` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL
);
