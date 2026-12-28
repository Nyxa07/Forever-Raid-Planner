import type { InstanceId, Role } from '@frp/shared';

/** Joueurs visés par une règle : ceux qui remplissent toutes les conditions données. */
export interface Profile {
  /** Rôle choisi à l'inscription. */
  role?: Role;
  classIds?: number[];
  /**
   * Arbres de talents principaux, d'une spécialisation active ou non : Blizzard ne dit que celle de la
   * dernière déconnexion, alors que le rôle choisi annonce celle qui servira.
   */
  trees?: number[];
}

/**
 * Règles de répartition d'un raid. Ce sont des données : l'algorithme qui les lit (`compose.ts`) ne
 * connaît ni les raids, ni les classes. Il cherche le plus grand total de points : les poids
 * s'additionnent, une fois par joueur visé.
 */
export interface Rules {
  /** Nombre conseillé, s'il faut choisir : jusqu'à `min`, avant les DPS ; au-delà de `max`, après. */
  counts: Record<'tank' | 'healer', { min: number; max: number }>;
  /** Répartir ces joueurs entre les groupes : chaque paire réunie coûte `weight`. */
  spread: Record<string, { who: Profile; weight: number }>;
  /**
   * Rapprocher : chaque joueur `who` dont le groupe a un joueur `near`, qui peut être lui-même,
   * rapporte `weight`.
   */
  together: Record<string, { who: Profile; near: Profile; weight: number }>;
}

/** Ce qu'un raid change : une règle du même nom est remplacée, une autre ajoutée. Poids 0 : retirée. */
export interface RuleChanges extends Partial<Omit<Rules, 'counts'>> {
  counts?: Partial<Rules['counts']>;
}

/** Identifiants de Blizzard. */
export const CLASS = {
  warrior: 1,
  paladin: 2,
  hunter: 3,
  rogue: 4,
  priest: 5,
  shaman: 7,
  warlock: 9,
};
export const TREE = { feral: 134, enhancement: 373 };

const TANK: Profile = { role: 'tank' };
const HEALER: Profile = { role: 'healer' };
const HUNTER: Profile = { classIds: [CLASS.hunter] };

/** En Forever, la plupart des buffs touchent tout le raid. Ces règles suivent ceux limités au groupe. */
const DEFAULT_RULES: Omit<Rules, 'counts'> = {
  spread: {
    tanks: { who: TANK, weight: 100 },
    healers: { who: HEALER, weight: 40 },
  },
  together: {
    tankAura: { who: TANK, near: { classIds: [CLASS.paladin] }, weight: 20 },
    tankBloodPact: { who: TANK, near: { classIds: [CLASS.warlock] }, weight: 15 },
    healerManaTotem: { who: HEALER, near: { classIds: [CLASS.shaman] }, weight: 12 },
    // Un prêtre inscrit en DPS est un prêtre Ombre.
    tankVampiricEmbrace: { who: TANK, near: { role: 'dps', classIds: [CLASS.priest] }, weight: 5 },
    // Le hurlement augmente les dégâts physiques : ces classes, et ces arbres pour les autres.
    meleeHowl: {
      who: { role: 'dps', classIds: [CLASS.warrior, CLASS.paladin, CLASS.rogue] },
      near: HUNTER,
      weight: 2,
    },
    hybridMeleeHowl: {
      who: { role: 'dps', trees: [TREE.feral, TREE.enhancement] },
      near: HUNTER,
      weight: 2,
    },
  },
};

function defaultCounts(raidSize: number): Rules['counts'] {
  if (raidSize <= 5) return { tank: { min: 1, max: 1 }, healer: { min: 1, max: 1 } };
  if (raidSize <= 10) return { tank: { min: 2, max: 2 }, healer: { min: 2, max: 3 } };
  if (raidSize <= 20) return { tank: { min: 2, max: 2 }, healer: { min: 4, max: 5 } };
  return { tank: { min: 2, max: 3 }, healer: { min: 8, max: 12 } };
}

/** Règles propres à certains raids. Aucune pour l'instant : tous suivent celles par défaut. */
export const RAID_RULES: Partial<Record<InstanceId, RuleChanges>> = {};

export const rulesFor = (raidSize: number, changes: RuleChanges = {}): Rules => ({
  counts: { ...defaultCounts(raidSize), ...changes.counts },
  spread: { ...DEFAULT_RULES.spread, ...changes.spread },
  together: { ...DEFAULT_RULES.together, ...changes.together },
});
