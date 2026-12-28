CREATE TABLE `item_levels` (
	`item_id` integer PRIMARY KEY NOT NULL,
	`level` integer NOT NULL,
	`read_at` integer NOT NULL
);
--> statement-breakpoint
-- Des niveaux venaient de Classic Era, parfois faux : relire tous les objets, dès le premier entretien.
DELETE FROM `items`;
--> statement-breakpoint
UPDATE `guilds` SET `synced_at` = NULL;
