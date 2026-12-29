CREATE TABLE `guild_webhooks` (
	`guild_id` integer PRIMARY KEY NOT NULL,
	`webhook_id` text NOT NULL,
	`token` text NOT NULL
);
--> statement-breakpoint
ALTER TABLE `raids` ADD `discord_posted_at` integer;--> statement-breakpoint
ALTER TABLE `raids` ADD `discord_posted_to` text;