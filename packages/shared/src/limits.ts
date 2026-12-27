/**
 * Limites de saisie, communes à l'API et aux formulaires. Hors des schémas, pour ne pas charger Zod
 * dans le front.
 */
export const LIMITS = {
  title: 80,
  description: 1000,
  comment: 200,
  groupName: 40,
  groups: 10,
  groupSize: { min: 5, max: 40 },
} as const;
