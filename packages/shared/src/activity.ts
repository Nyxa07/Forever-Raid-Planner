import { z } from 'zod';
import { INSTANCE_IDS, ROLES } from './wow.ts';

const count = z.number().int();

/**
 * Raids d'une guilde, dont l'heure est passée, sur les `ACTIVITY_WEEKS` dernières semaines. Seul le noyau,
 * `raidWeeks` et `core`, remonte plus loin s'il le faut.
 */
export const guildActivitySchema = z.object({
  /** De la semaine en cours à la plus ancienne. `planned` comprend les annulés. */
  weeks: z.array(z.object({ start: z.iso.date(), planned: count, cancelled: count })),
  /** Raids non annulés ; la suite ne porte que sur ceux-là. */
  raids: count,
  /**
   * Raids de chaque instance, la plus fréquente d'abord. `average` est la part moyenne des places prises
   * par les inscrits présents : 1 pour un raid complet, plus s'il déborde.
   */
  fill: z.array(z.object({ instance: z.enum(INSTANCE_IDS), raids: count, average: z.number() })),
  /** Raids qui avaient moins de tanks, ou de soigneurs, que le minimum conseillé. */
  shortages: z.object({ tank: count, healer: count }),
  /** Semaines où la guilde a déjà eu un raid non annulé ; compte jusqu'à `CORE_WEEKS.counted`. */
  raidWeeks: count,
  /**
   * Noyau régulier. Null si `raids` vaut 0, la guilde étant à l'arrêt, ou tant que `raidWeeks` n'atteint pas
   * `CORE_WEEKS.counted`. Rien ne dit qui en est loin : aucun chiffre par joueur ne sort d'ici.
   */
  core: z
    .object({
      /** Le mercredi qui ouvre la plus ancienne des semaines comptées. */
      since: z.iso.date(),
      /** Par ordre alphabétique. */
      members: z.array(z.object({ userId: z.number().int(), name: z.string() })),
    })
    .nullable(),
});
export type GuildActivity = z.infer<typeof guildActivitySchema>;

/**
 * Raids d'un joueur sur la même période, toutes guildes et raids ouverts compris. Lui seul la reçoit.
 * Chaque détail va du plus fréquent au moins fréquent.
 */
export const playerActivitySchema = z.object({
  /** Raids non annulés où il était inscrit présent ; les détails ne portent que sur ceux-là. */
  raids: count,
  byInstance: z.array(z.object({ instance: z.enum(INSTANCE_IDS), raids: count })),
  /** `character` vaut null une fois ses données Blizzard effacées : ceux d'une même classe sont réunis. */
  byCharacter: z.array(
    z.object({
      character: z.object({ id: z.number().int(), fullName: z.string() }).nullable(),
      classId: z.number().int(),
      raids: count,
    }),
  ),
  byRole: z.array(z.object({ role: z.enum(ROLES), raids: count })),
  /**
   * Sa place dans les `raids` dont les groupes étaient publiés à l'heure du raid. Les autres n'y sont
   * pas : il découvrirait un brouillon.
   */
  placed: z.object({ raids: count, group: count, bench: count }),
  /**
   * Raids non annulés où il était inscrit présent dans les 24 heures d'avant, puis absent ou retiré à
   * l'heure dite. Aucun de ceux décalés dans ces 24 heures.
   */
  lateWithdrawals: count,
});
export type PlayerActivity = z.infer<typeof playerActivitySchema>;
