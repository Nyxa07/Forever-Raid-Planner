-- Un raid a désormais un groupe par tranche de cinq places, de sa création à sa suppression.
-- Groupes en trop : leurs joueurs redeviennent « à placer ».
DELETE FROM `group_members` WHERE `group_id` IN (
  SELECT `g`.`id` FROM `groups` `g` JOIN `raids` `r` ON `r`.`id` = `g`.`raid_id`
  WHERE `g`.`position` >= (`r`.`raid_size` + 4) / 5
);
--> statement-breakpoint
DELETE FROM `groups` WHERE `position` >= (
  SELECT (`r`.`raid_size` + 4) / 5 FROM `raids` `r` WHERE `r`.`id` = `groups`.`raid_id`
);
--> statement-breakpoint
-- Groupes manquants, à la suite de ceux qui existent.
WITH RECURSIVE `numbers`(`n`) AS (SELECT 1 UNION ALL SELECT `n` + 1 FROM `numbers` WHERE `n` < 8)
INSERT INTO `groups` (`raid_id`, `name`, `position`)
SELECT `r`.`id`, 'Groupe ' || `n`, `n` - 1 FROM `raids` `r` JOIN `numbers`
WHERE `n` <= (`r`.`raid_size` + 4) / 5
  AND `n` > (SELECT count(*) FROM `groups` `g` WHERE `g`.`raid_id` = `r`.`id`);
