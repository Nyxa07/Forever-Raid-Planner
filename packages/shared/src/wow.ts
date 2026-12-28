/**
 * Raids ouverts sur WoW Forever, sous leur nom français officiel. Saisis à la main : le journal des
 * donjons de l'API est vide. Les clés sont enregistrées en base : ne jamais en retirer ni en renommer.
 */
export const INSTANCES = {
  'barrow-deeps': { name: 'Profondeurs des Saisons', raidSize: 10 },
  'hyjal-summit': { name: "Sommet d'Hyjal", raidSize: 20 },
  onyxia: { name: "Repaire d'Onyxia", raidSize: 40 },
  other: { name: 'Autre', raidSize: 10 },
} as const;

export type InstanceId = keyof typeof INSTANCES;

/** Un onglet ouvert avant une mise à jour peut recevoir une instance qu'il ne connaît pas encore. */
export const instanceName = (id: string): string =>
  (INSTANCES as Record<string, { name: string } | undefined>)[id]?.name ?? 'Instance inconnue';

export const INSTANCE_IDS = Object.keys(INSTANCES) as [InstanceId, ...InstanceId[]];

/** Un groupe compte cinq joueurs, comme en jeu. */
export const GROUP_SIZE = 5;

/** Nombre de groupes d'un raid : de quoi asseoir tout le monde, le dernier pouvant être incomplet. */
export const groupCount = (raidSize: number) => Math.ceil(raidSize / GROUP_SIZE);

export const ROLES = ['tank', 'healer', 'melee', 'ranged'] as const;
export type Role = (typeof ROLES)[number];
export const ROLE_LABELS: Record<Role, string> = {
  tank: 'Tank',
  healer: 'Soin',
  melee: 'DPS mêlée',
  ranged: 'DPS distance',
};

export const ATTENDANCES = ['present', 'maybe', 'absent'] as const;
export type Attendance = (typeof ATTENDANCES)[number];
export const ATTENDANCE_LABELS: Record<Attendance, string> = {
  present: 'Présent',
  maybe: 'Peut-être',
  absent: 'Absent',
};

/** En dessous, Blizzard ne donne pas de fiche à un personnage. */
export const MIN_SHEET_LEVEL = 10;

/** Classes de Forever, avec leur couleur usuelle, indexées par identifiant Blizzard. */
export const CLASSES: Record<number, { name: string; color: string }> = {
  1: { name: 'Guerrier', color: '#C69B6D' },
  2: { name: 'Paladin', color: '#F48CBA' },
  3: { name: 'Chasseur', color: '#AAD372' },
  4: { name: 'Voleur', color: '#FFF468' },
  5: { name: 'Prêtre', color: '#FFFFFF' },
  7: { name: 'Chaman', color: '#0070DD' },
  8: { name: 'Mage', color: '#3FC7EB' },
  9: { name: 'Démoniste', color: '#8788EE' },
  11: { name: 'Druide', color: '#FF7C0A' },
};
