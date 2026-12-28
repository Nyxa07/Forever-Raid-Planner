-- Les pièces d'équipement portent désormais leurs statistiques : relire toutes les fiches, dès le premier
-- entretien. Celles des personnages sans guilde sont relues à chaque entretien.
DELETE FROM `sheets`;
--> statement-breakpoint
UPDATE `guilds` SET `synced_at` = NULL;
