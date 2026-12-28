CREATE TABLE `guild_settings` (
	`guild_id` integer PRIMARY KEY NOT NULL,
	`raid_rank` integer,
	`settings_rank` integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE `characters` ADD `guild_rank` integer;
--> statement-breakpoint
-- Les droits dépendent désormais du rang : relire les membres de toutes les guildes, dès le premier
-- entretien.
UPDATE `guilds` SET `synced_at` = NULL;
