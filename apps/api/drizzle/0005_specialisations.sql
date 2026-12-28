ALTER TABLE `signups` ADD `spec` text;--> statement-breakpoint
-- Le rôle « DPS » se divise en deux : d'après la classe, et pour un druide ou un chaman, d'après la
-- dernière spécialisation jouée (Combat farouche ou Amélioration), si elle est connue.
UPDATE `signups` SET `role` = CASE
	WHEN (SELECT `class_id` FROM `characters` WHERE `id` = `signups`.`character_id`) IN (3, 5, 8, 9) THEN 'ranged'
	WHEN (SELECT `class_id` FROM `characters` WHERE `id` = `signups`.`character_id`) IN (7, 11) AND NOT EXISTS (
		SELECT 1 FROM `sheets`, json_each(`sheets`.`specializations`) AS `spec`
		WHERE `sheets`.`character_id` = `signups`.`character_id`
			AND `spec`.`value` ->> '$.isActive' = 1
			AND `spec`.`value` ->> '$.trees[0].id' IN (134, 373)
	) THEN 'ranged'
	ELSE 'melee'
END WHERE `role` = 'dps';
