import {
  type CharacterSheet,
  mainTree,
  type Role,
  SPECS,
  type Specialization,
  type Statistics,
} from '@frp/shared';

const whole = (value: number) => Math.round(value).toLocaleString('fr-FR');
const percent = (value: number) =>
  (value / 100).toLocaleString('fr-FR', { style: 'percent', maximumFractionDigits: 1 });
const damage = (hit: { min: number; max: number } | null) =>
  hit && `${whole(hit.min)} – ${whole(hit.max)}`;

/** Libellé et valeur de chaque statistique ; null quand le personnage n'en a pas l'usage. */
const STATS = {
  health: (s) => ['Vie', whole(s.health)],
  resource: (s) => [s.resource.name, whole(s.resource.max)],
  strength: (s) => ['Force', whole(s.strength)],
  agility: (s) => ['Agilité', whole(s.agility)],
  stamina: (s) => ['Endurance', whole(s.stamina)],
  intellect: (s) => ['Intelligence', whole(s.intellect)],
  spirit: (s) => ['Esprit', whole(s.spirit)],
  armor: (s) => ['Armure', whole(s.armor)],
  defense: (s) => ['Défense', whole(s.defense)],
  dodge: (s) => ['Esquive', percent(s.dodge)],
  parry: (s) => ['Parade', percent(s.parry)],
  block: (s) => ['Blocage', percent(s.block)],
  mainHand: (s) => ['Dégâts, main droite', damage(s.melee.mainHand)],
  offHand: (s) => ['Dégâts, main gauche', damage(s.melee.offHand)],
  attackPower: (s) => ["Puissance d'attaque", whole(s.melee.attackPower)],
  hit: (s) => ['Toucher', percent(s.melee.hit)],
  crit: (s) => ['Critique', percent(s.melee.crit)],
  haste: (s) => ['Hâte', percent(s.melee.haste)],
  expertise: (s) => ['Expertise', percent(s.melee.expertise)],
  rangedWeapon: (s) => ['Dégâts à distance', damage(s.ranged.weapon)],
  rangedAttackPower: (s) => ["Puissance d'attaque à distance", whole(s.ranged.attackPower)],
  rangedHit: (s) => ['Toucher à distance', percent(s.ranged.hit)],
  rangedCrit: (s) => ['Critique à distance', percent(s.ranged.crit)],
  rangedHaste: (s) => ['Hâte à distance', percent(s.ranged.haste)],
  spellPower: (s) => ['Puissance des sorts', whole(s.spells.power)],
  healing: (s) => ['Puissance des soins', whole(s.spells.healing)],
  spellHit: (s) => ['Toucher des sorts', percent(s.spells.hit)],
  spellCrit: (s) => ['Critique des sorts', percent(s.spells.crit)],
  spellHaste: (s) => ['Hâte des sorts', percent(s.spells.haste)],
  penetration: (s) => ['Pénétration des sorts', whole(s.spells.penetration)],
  manaRegen: ({ manaRegen }) => [
    'Régén. de mana (5 s)',
    manaRegen && `${whole(manaRegen.resting)}, ${whole(manaRegen.casting)} en incantant`,
  ],
  fire: (s) => ['Feu', whole(s.resistances.fire)],
  nature: (s) => ['Nature', whole(s.resistances.nature)],
  frost: (s) => ['Givre', whole(s.resistances.frost)],
  shadow: (s) => ['Ombre', whole(s.resistances.shadow)],
  arcane: (s) => ['Arcanes', whole(s.resistances.arcane)],
} satisfies Record<string, (s: Statistics) => [label: string, value: string | null]>;
type StatId = keyof typeof STATS;

/** Rangées comme sur la feuille de personnage du jeu. */
const GROUPS = [
  {
    id: 'attributes',
    title: 'Caractéristiques',
    stats: ['health', 'resource', 'strength', 'agility', 'stamina', 'intellect', 'spirit'],
  },
  { id: 'defense', title: 'Défense', stats: ['armor', 'defense', 'dodge', 'parry', 'block'] },
  {
    id: 'melee',
    title: 'Mêlée',
    stats: ['mainHand', 'offHand', 'attackPower', 'hit', 'crit', 'haste', 'expertise'],
  },
  {
    id: 'ranged',
    title: 'Distance',
    stats: ['rangedWeapon', 'rangedAttackPower', 'rangedHit', 'rangedCrit', 'rangedHaste'],
  },
  {
    id: 'spells',
    title: 'Sorts',
    stats: [
      'spellPower',
      'healing',
      'spellHit',
      'spellCrit',
      'spellHaste',
      'penetration',
      'manaRegen',
    ],
  },
  {
    id: 'resistances',
    title: 'Résistances',
    stats: ['fire', 'nature', 'frost', 'shadow', 'arcane'],
  },
] as const satisfies { id: string; title: string; stats: StatId[] }[];
export type StatisticGroupId = (typeof GROUPS)[number]['id'];

const HUNTER = 3;
const MAIN: Record<Exclude<Role, 'ranged'> | 'hunter' | 'caster', StatId[]> = {
  tank: ['health', 'armor', 'defense', 'dodge', 'parry', 'block'],
  healer: ['resource', 'healing', 'intellect', 'spirit', 'manaRegen', 'spellCrit'],
  melee: ['attackPower', 'hit', 'crit', 'expertise'],
  hunter: ['rangedAttackPower', 'rangedHit', 'rangedCrit'],
  caster: ['spellPower', 'spellHit', 'spellCrit', 'intellect'],
};

/**
 * Ce qui compte pour la spécialisation active : pour ses deux rôles si elle en permet deux, rien sans
 * talent.
 */
function mainStats(specializations: Specialization[]): StatId[] {
  const treeId = mainTree(specializations)?.id;
  const stats = Object.values(SPECS)
    .filter((spec) => spec.treeId === treeId)
    .flatMap(({ classId, role }) => {
      if (role !== 'ranged') return MAIN[role];
      return MAIN[classId === HUNTER ? 'hunter' : 'caster'];
    });
  // Deux rôles peuvent compter sur la même.
  return [...new Set(stats)];
}

export interface StatisticRow {
  id: string;
  label: string;
  value: string;
}

export interface StatisticsView {
  /** Celles qui comptent pour la spécialisation active. */
  main: StatisticRow[];
  /** Les autres ; un groupe dont tout est en tête n'y est pas. */
  groups: { id: StatisticGroupId; title: string; rows: StatisticRow[] }[];
}

/** Statistiques à montrer sur une fiche ; null tant que Blizzard n'en a donné aucune. */
export function viewStatistics({
  specializations,
  statistics,
}: Pick<CharacterSheet, 'specializations' | 'statistics'>): StatisticsView | null {
  if (!statistics) return null;
  const rowsOf = (ids: StatId[]): StatisticRow[] =>
    ids.flatMap((id) => {
      const [label, value] = STATS[id](statistics);
      return value === null ? [] : [{ id, label, value }];
    });
  const main = mainStats(specializations);
  const groups = GROUPS.map(({ id, title, stats }) => ({
    id,
    title,
    rows: rowsOf(stats.filter((stat) => !main.includes(stat))),
  }));
  return { main: rowsOf(main), groups: groups.filter(({ rows }) => rows.length > 0) };
}
