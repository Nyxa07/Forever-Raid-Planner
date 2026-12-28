import { type RaidDetail, ROLES, type Role, type Roster, type Signup } from '@frp/shared';

/** Où se trouve un inscrit : dans le groupe de ce rang, remplaçant ou encore à placer. */
export type Place = number | 'bench' | 'unplaced';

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

/** Un nom vide ou inchangé laisse le groupe tel quel. */
export function renameGroup(roster: Roster, index: number, name: string): Roster {
  const trimmed = name.trim();
  if (!trimmed || trimmed === roster.groups[index]?.name) return roster;
  return {
    ...roster,
    groups: roster.groups.map((group, i) => (i === index ? { ...group, name: trimmed } : group)),
  };
}

/** Tanks, soigneurs puis DPS, sans changer l'ordre au sein d'un rôle. */
const byRole = (signups: Signup[]) =>
  signups.toSorted((a, b) => ROLES.indexOf(a.role) - ROLES.indexOf(b.role));

/** Inscrits correspondant à `ids`, rangés par rôle ; ignore ceux qui se sont retirés depuis. */
export function membersOf(signups: Signup[], ids: number[]): Signup[] {
  return byRole(ids.flatMap((id) => signups.find((signup) => signup.id === id) ?? []));
}

const isAvailable = (signup: Signup) => signup.attendance !== 'absent';

export function unplacedSignups(roster: Roster, signups: Signup[]): Signup[] {
  return byRole(
    signups.filter((signup) => isAvailable(signup) && placeOf(roster, signup.id) === 'unplaced'),
  );
}

/** Sans les joueurs qui se sont retirés, ou sont devenus absents. */
export function withoutUnavailable({ groups, bench }: Roster, signups: Signup[]): Roster {
  const available = new Set(signups.filter(isAvailable).map((signup) => signup.id));
  const keep = (ids: number[]) => ids.filter((id) => available.has(id));
  return {
    groups: groups.map((group) => ({ ...group, signupIds: keep(group.signupIds) })),
    bench: keep(bench),
  };
}

/** Vrai s'il reste quelqu'un à placer, ou une place qu'un remplaçant peut prendre. */
export function canComplete(roster: Roster, { signups, raidSize }: RaidDetail): boolean {
  const seated = roster.groups.reduce((total, group) => total + group.signupIds.length, 0);
  return (
    unplacedSignups(roster, signups).length > 0 || (roster.bench.length > 0 && seated < raidSize)
  );
}

export function countByRole(signups: Signup[]): RaidDetail['presentByRole'] {
  const count = (role: Role) => signups.filter((signup) => signup.role === role).length;
  return {
    tank: count('tank'),
    healer: count('healer'),
    melee: count('melee'),
    ranged: count('ranged'),
  };
}

/** Un nom complet par ligne, pour inviter en jeu. */
export function inviteList(signups: Signup[]): string {
  return signups.flatMap((signup) => signup.character?.fullName ?? []).join('\n');
}
