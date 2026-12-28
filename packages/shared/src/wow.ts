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

export const ROLES = ['tank', 'healer', 'dps'] as const;
export type Role = (typeof ROLES)[number];
export const ROLE_LABELS: Record<Role, string> = { tank: 'Tank', healer: 'Soin', dps: 'DPS' };

export const ATTENDANCES = ['present', 'maybe', 'absent'] as const;
export type Attendance = (typeof ATTENDANCES)[number];
export const ATTENDANCE_LABELS: Record<Attendance, string> = {
  present: 'Présent',
  maybe: 'Peut-être',
  absent: 'Absent',
};

/** Couleurs de classe usuelles du jeu, indexées par identifiant de classe Blizzard. */
export const CLASS_COLORS: Record<number, string> = {
  1: '#C69B6D',
  2: '#F48CBA',
  3: '#AAD372',
  4: '#FFF468',
  5: '#FFFFFF',
  7: '#0070DD',
  8: '#3FC7EB',
  9: '#8788EE',
  11: '#FF7C0A',
};
