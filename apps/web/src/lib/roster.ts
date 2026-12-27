import type { RaidDetail, Role, Roster, Signup } from '@frp/shared';

/** Où se trouve un inscrit : dans le groupe de ce rang, remplaçant ou encore à placer. */
export type Place = number | 'bench' | 'unplaced';

/** Limite de l'API, au-delà de laquelle elle refuse la répartition. */
export const MAX_GROUPS = 10;

export function placeOf(roster: Roster, signupId: number): Place {
  if (roster.bench.includes(signupId)) return 'bench';
  const index = roster.groups.findIndex((group) => group.signupIds.includes(signupId));
  return index === -1 ? 'unplaced' : index;
}

/** Déplace un inscrit à la fin de sa nouvelle place ; rend `roster` lui-même si rien ne change. */
export function movePlayer(roster: Roster, signupId: number, to: Place): Roster {
  if (placeOf(roster, signupId) === to) return roster;
  const update = (ids: number[], isTarget: boolean) => {
    const others = ids.filter((id) => id !== signupId);
    return isTarget ? [...others, signupId] : others;
  };
  return {
    groups: roster.groups.map((group, index) => ({
      ...group,
      signupIds: update(group.signupIds, index === to),
    })),
    bench: update(roster.bench, to === 'bench'),
  };
}

export function addGroup(roster: Roster): Roster {
  const names = new Set(roster.groups.map((group) => group.name));
  let number = 1;
  while (names.has(`Groupe ${number}`)) number++;
  return { ...roster, groups: [...roster.groups, { name: `Groupe ${number}`, signupIds: [] }] };
}

/** Un nom vide ou inchangé laisse le groupe tel quel. */
export function renameGroup(roster: Roster, index: number, name: string): Roster {
  const trimmed = name.trim();
  if (!trimmed || trimmed === roster.groups[index]?.name) return roster;
  return {
    ...roster,
    groups: roster.groups.map((group, i) => (i === index ? { ...group, name: trimmed } : group)),
  };
}

/** Les joueurs du groupe supprimé redeviennent « à placer ». */
export function removeGroup(roster: Roster, index: number): Roster {
  return { ...roster, groups: roster.groups.filter((_, i) => i !== index) };
}

/** Inscrits correspondant à `ids`, dans cet ordre ; ignore ceux qui se sont retirés depuis. */
export function membersOf(signups: Signup[], ids: number[]): Signup[] {
  return ids.flatMap((id) => signups.find((signup) => signup.id === id) ?? []);
}

export function unplacedSignups(roster: Roster, signups: Signup[]): Signup[] {
  return signups.filter(
    (signup) => signup.attendance !== 'absent' && placeOf(roster, signup.id) === 'unplaced',
  );
}

export function countByRole(signups: Signup[]): RaidDetail['presentByRole'] {
  const count = (role: Role) => signups.filter((signup) => signup.role === role).length;
  return { tank: count('tank'), healer: count('healer'), dps: count('dps') };
}

/** Un nom complet par ligne, pour inviter en jeu. */
export function inviteList(signups: Signup[]): string {
  return signups.flatMap((signup) => signup.character?.fullName ?? []).join('\n');
}
