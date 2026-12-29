import type { Specialization } from './characters.ts';
import type { Role } from './wow.ts';

interface Spec {
  classId: number;
  /** Identifiant Blizzard de l'arbre de talents. */
  treeId: number;
  name: string;
  role: Role;
}

/**
 * Spécialisations proposées à l'inscription ; chacune donne son rôle. Combat farouche est la seule à en
 * permettre deux, d'où deux choix. Les inscriptions enregistrent la clé : la retirer ou la renommer demande
 * une migration.
 */
export const SPECS = {
  'warrior-arms': { classId: 1, treeId: 26, name: 'Armes', role: 'melee' },
  'warrior-fury': { classId: 1, treeId: 256, name: 'Fureur', role: 'melee' },
  'warrior-protection': { classId: 1, treeId: 257, name: 'Protection', role: 'tank' },
  'paladin-holy': { classId: 2, treeId: 594, name: 'Sacré', role: 'healer' },
  'paladin-protection': { classId: 2, treeId: 267, name: 'Protection', role: 'tank' },
  'paladin-retribution': { classId: 2, treeId: 184, name: 'Vindicte', role: 'melee' },
  'hunter-beast-mastery': { classId: 3, treeId: 50, name: 'Maîtrise des bêtes', role: 'ranged' },
  'hunter-marksmanship': { classId: 3, treeId: 163, name: 'Précision', role: 'ranged' },
  'hunter-survival': { classId: 3, treeId: 51, name: 'Survie', role: 'ranged' },
  'rogue-assassination': { classId: 4, treeId: 253, name: 'Assassinat', role: 'melee' },
  'rogue-combat': { classId: 4, treeId: 38, name: 'Combat', role: 'melee' },
  'rogue-subtlety': { classId: 4, treeId: 39, name: 'Finesse', role: 'melee' },
  'priest-discipline': { classId: 5, treeId: 613, name: 'Discipline', role: 'healer' },
  'priest-holy': { classId: 5, treeId: 56, name: 'Sacré', role: 'healer' },
  'priest-shadow': { classId: 5, treeId: 78, name: "Magie de l'ombre", role: 'ranged' },
  'shaman-elemental': { classId: 7, treeId: 375, name: 'Combat élémentaire', role: 'ranged' },
  'shaman-enhancement': { classId: 7, treeId: 373, name: 'Amélioration', role: 'melee' },
  'shaman-restoration': { classId: 7, treeId: 374, name: 'Restauration', role: 'healer' },
  'mage-arcane': { classId: 8, treeId: 237, name: 'Arcane', role: 'ranged' },
  'mage-fire': { classId: 8, treeId: 8, name: 'Feu', role: 'ranged' },
  'mage-frost': { classId: 8, treeId: 6, name: 'Givre', role: 'ranged' },
  'warlock-affliction': { classId: 9, treeId: 355, name: 'Affliction', role: 'ranged' },
  'warlock-demonology': { classId: 9, treeId: 354, name: 'Démonologie', role: 'ranged' },
  'warlock-destruction': { classId: 9, treeId: 593, name: 'Destruction', role: 'ranged' },
  'druid-balance': { classId: 11, treeId: 574, name: 'Équilibre', role: 'ranged' },
  'druid-feral-tank': { classId: 11, treeId: 134, name: 'Combat farouche (tank)', role: 'tank' },
  'druid-feral-melee': { classId: 11, treeId: 134, name: 'Combat farouche (DPS)', role: 'melee' },
  'druid-restoration': { classId: 11, treeId: 573, name: 'Restauration', role: 'healer' },
} as const satisfies Record<string, Spec>;

export type SpecId = keyof typeof SPECS;
export const SPEC_IDS = Object.keys(SPECS) as [SpecId, ...SpecId[]];

/** Un onglet ouvert avant une mise à jour peut recevoir une spécialisation qu'il ne connaît pas encore. */
export const specName = (id: string): string =>
  (SPECS as Record<string, Spec | undefined>)[id]?.name ?? 'Spécialisation inconnue';

/** Choix d'un personnage à l'inscription. */
export const specsOf = (classId: number): SpecId[] =>
  SPEC_IDS.filter((id) => SPECS[id].classId === classId);

/**
 * Arbre principal de la spécialisation active ; null sans aucun point de talent. Hors des schémas, pour ne
 * pas charger Zod dans le front.
 */
export const mainTree = (specializations: Specialization[]) =>
  specializations.find((s) => s.isActive)?.trees[0] ?? null;
