CREATE TABLE `raid_log` (
	`id` integer PRIMARY KEY NOT NULL,
	`raid_id` text NOT NULL,
	`starts_at` integer NOT NULL,
	`status` text NOT NULL,
	`roster_published` integer NOT NULL,
	`at` integer NOT NULL,
	FOREIGN KEY (`raid_id`) REFERENCES `raids`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `raid_log_raid_idx` ON `raid_log` (`raid_id`);--> statement-breakpoint
CREATE TABLE `raid_run_players` (
	`run_id` integer NOT NULL,
	`user_id` integer NOT NULL,
	`spec` text NOT NULL,
	`attendance` text NOT NULL,
	`placement` text NOT NULL,
	`group_position` integer,
	PRIMARY KEY(`run_id`, `user_id`),
	FOREIGN KEY (`run_id`) REFERENCES `raid_runs`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `raid_runs` (
	`id` integer PRIMARY KEY NOT NULL,
	`raid_id` text NOT NULL,
	`starts_at` integer NOT NULL,
	`instance` text NOT NULL,
	`raid_size` integer NOT NULL,
	`guild_id` integer,
	`roster_published` integer NOT NULL,
	FOREIGN KEY (`raid_id`) REFERENCES `raids`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `raid_runs_raid_start` ON `raid_runs` (`raid_id`,`starts_at`);--> statement-breakpoint
CREATE TABLE `signup_log` (
	`id` integer PRIMARY KEY NOT NULL,
	`raid_id` text NOT NULL,
	`user_id` integer NOT NULL,
	`attendance` text,
	`spec` text,
	`at` integer NOT NULL,
	FOREIGN KEY (`raid_id`) REFERENCES `raids`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `signup_log_raid_user_idx` ON `signup_log` (`raid_id`,`user_id`);