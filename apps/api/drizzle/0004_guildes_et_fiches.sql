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
-- Le nom d'une guilde était recopié sur chacun de ses membres : reprendre le plus récent.
INSERT INTO `guilds` (`id`, `name`)
SELECT `guild_id`, coalesce(`guild_name`, 'Guilde inconnue') FROM `characters`
WHERE `guild_id` IS NOT NULL
GROUP BY `guild_id` HAVING max(`refreshed_at`);
--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_characters` (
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
INSERT INTO `__new_characters`("id", "user_id", "name", "surname", "slug", "level", "class_id", "class_name", "race_name", "faction", "ruleset_name", "guild_id", "refreshed_at") SELECT "id", "user_id", "name", "surname", "slug", "level", "class_id", "class_name", "race_name", "faction", "ruleset_name", "guild_id", "refreshed_at" FROM `characters`;--> statement-breakpoint
DROP TABLE `characters`;--> statement-breakpoint
ALTER TABLE `__new_characters` RENAME TO `characters`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `characters_user_idx` ON `characters` (`user_id`);--> statement-breakpoint
CREATE INDEX `characters_guild_idx` ON `characters` (`guild_id`);