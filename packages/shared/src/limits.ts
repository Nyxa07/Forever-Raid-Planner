/**
 * Limites de saisie, communes à l'API et aux formulaires. Hors des schémas, pour ne pas charger Zod
 * dans le front.
 */
export const LIMITS = {
  title: 80,
  description: 1000,
  comment: 200,
  groupName: 40,
  webhookUrl: 300,
  raidSize: { min: 5, max: 40 },
  /** Une guilde a dix rangs au plus, du GM (0) au dernier (9). */
  guildRank: 9,
} as const;
