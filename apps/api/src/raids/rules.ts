import { groupCount, type InstanceId, type Role, type SpecId } from '@frp/shared';

/** Joueurs visés par une règle : ceux qui remplissent toutes les conditions données. */
export interface Profile {
  /** Rôle que donne la spécialisation choisie à l'inscription. */
  role?: Role;
  classIds?: number[];
  /** Une inscription d'avant ce choix n'en a pas, et n'en remplit donc aucune. */
  specs?: SpecId[];
}

/**
 * Règles de répartition d'un raid. Ce sont des données : l'algorithme qui les lit (`compose.ts`) ne
 * connaît ni les raids, ni les classes. Il cherche le plus grand total de points : les poids
 * s'additionnent, une fois par joueur visé.
 */
export interface Rules {
  /** Nombre conseillé, s'il faut choisir : jusqu'à `min`, avant les autres ; au-delà de `max`, après. */
  counts: Partial<Record<Role, { min: number; max: number }>>;
  /** Répartir ces joueurs entre les groupes : chaque paire réunie coûte `weight`. */
  spread: Record<string, { who: Profile; weight: number }>;
  /**
   * Rapprocher : chaque joueur `who` dont le groupe a un joueur `near`, qui peut être lui-même,
   * rapporte `weight`.
   */
  together: Record<string, { who: Profile; near: Profile; weight: number }>;
}

/**
 * Ce qu'un raid change : une règle du même nom est remplacée, une autre ajoutée. Pour ne changer que le
 * poids, ou la retirer avec un poids de 0 : `{ ...DEFAULT_RULES.spread.healers, weight: 0 }`.
 */
export type RuleChanges = Partial<Rules>;

/** Identifiants de Blizzard. */
export const CLASS = { paladin: 2, hunter: 3, shaman: 7, warlock: 9 };

const TANK: Profile = { role: 'tank' };
const HEALER: Profile = { role: 'healer' };

/** En Forever, la plupart des buffs touchent tout le raid. Ces règles suivent ceux limités au groupe. */
export const DEFAULT_RULES = {
  spread: {
    tanks: { who: TANK, weight: 100 },
    healers: { who: HEALER, weight: 40 },
  },
  together: {
    tankAura: { who: TANK, near: { classIds: [CLASS.paladin] }, weight: 20 },
    tankBloodPact: { who: TANK, near: { classIds: [CLASS.warlock] }, weight: 15 },
    healerManaTotem: { who: HEALER, near: { classIds: [CLASS.shaman] }, weight: 12 },
    tankVampiricEmbrace: { who: TANK, near: { specs: ['priest-shadow'] }, weight: 5 },
    meleeHowl: { who: { role: 'melee' }, near: { classIds: [CLASS.hunter] }, weight: 2 },
  },
} satisfies Omit<Rules, 'counts'>;

const between = (min: number, max: number) => ({ min, max });

/** Tanks et soigneurs conseillés, selon le nombre de groupes du raid : de un (5 places) à huit (40). */
const DEFAULT_COUNTS: Rules['counts'][] = [
  { tank: between(1, 1), healer: between(1, 1) },
  { tank: between(2, 2), healer: between(2, 3) },
  { tank: between(2, 2), healer: between(3, 4) },
  { tank: between(2, 2), healer: between(4, 5) },
  { tank: between(2, 3), healer: between(5, 7) },
  { tank: between(2, 3), healer: between(6, 9) },
  { tank: between(2, 3), healer: between(7, 10) },
  { tank: between(2, 3), healer: between(8, 12) },
];

/** Règles propres à certains raids. Aucune pour l'instant : tous suivent celles par défaut. */
export const RAID_RULES: Partial<Record<InstanceId, RuleChanges>> = {};

export const rulesFor = (raidSize: number, changes: RuleChanges = {}): Rules => ({
  counts: { ...DEFAULT_COUNTS[groupCount(raidSize) - 1], ...changes.counts },
  spread: { ...DEFAULT_RULES.spread, ...changes.spread },
  together: { ...DEFAULT_RULES.together, ...changes.together },
});
