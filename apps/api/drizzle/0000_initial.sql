CREATE TABLE `characters` (
	`id` integer PRIMARY KEY NOT NULL,
	`user_id` integer,
	`name` text NOT NULL,
	`surname` text NOT NULL,
	`slug` text NOT NULL,
	`level` integer NOT NULL,
	`class_id` integer NOT NULL,
	`class_name` text NOT NULL,
	`race_name` text NOT NULL,
	`faction` text NOT NULL,
	`ruleset_name` text,
	`guild_id` integer,
	`guild_as_of` integer,
	`refreshed_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`guild_id`) REFERENCES `guilds`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `characters_user_idx` ON `characters` (`user_id`);--> statement-breakpoint
CREATE INDEX `characters_guild_idx` ON `characters` (`guild_id`);--> statement-breakpoint
CREATE TABLE `group_members` (
	`signup_id` integer PRIMARY KEY NOT NULL,
	`group_id` integer,
	`position` integer NOT NULL,
	FOREIGN KEY (`signup_id`) REFERENCES `signups`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`group_id`) REFERENCES `groups`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `groups` (
	`id` integer PRIMARY KEY NOT NULL,
	`raid_id` text NOT NULL,
	`name` text NOT NULL,
	`position` integer NOT NULL,
	FOREIGN KEY (`raid_id`) REFERENCES `raids`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `groups_raid_idx` ON `groups` (`raid_id`);--> statement-breakpoint
CREATE TABLE `guilds` (
	`id` integer PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`slug` text,
	`synced_at` integer
);
--> statement-breakpoint
CREATE TABLE `items` (
	`id` integer PRIMARY KEY NOT NULL,
	`level` integer,
	`icon_url` text,
	`read_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `raid_managers` (
	`raid_id` text NOT NULL,
	`user_id` integer NOT NULL,
	PRIMARY KEY(`raid_id`, `user_id`),
	FOREIGN KEY (`raid_id`) REFERENCES `raids`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `raids` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` integer NOT NULL,
	`title` text NOT NULL,
	`instance` text NOT NULL,
	`starts_at` integer NOT NULL,
	`raid_size` integer NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`guild_id` integer,
	`status` text DEFAULT 'open' NOT NULL,
	`roster_published` integer DEFAULT false NOT NULL,
	`roster_version` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `sessions` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`user_id` integer NOT NULL,
	`expires_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `sheets` (
	`character_id` integer PRIMARY KEY NOT NULL,
	`equipment` text NOT NULL,
	`specializations` text NOT NULL,
	`professions` text NOT NULL,
	`complete` integer NOT NULL,
	`last_played_at` integer,
	`checked_at` integer NOT NULL,
	FOREIGN KEY (`character_id`) REFERENCES `characters`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `signups` (
	`id` integer PRIMARY KEY NOT NULL,
	`raid_id` text NOT NULL,
	`user_id` integer NOT NULL,
	`character_id` integer,
	`spec` text NOT NULL,
	`attendance` text NOT NULL,
	`comment` text DEFAULT '' NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`raid_id`) REFERENCES `raids`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`character_id`) REFERENCES `characters`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `signups_raid_user` ON `signups` (`raid_id`,`user_id`);--> statement-breakpoint
CREATE TABLE `users` (
	`id` integer PRIMARY KEY NOT NULL,
	`bnet_id` text NOT NULL,
	`battletag` text,
	`last_login_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_bnet_id_unique` ON `users` (`bnet_id`);