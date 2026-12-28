import { GROUP_SIZE, type Role, type Roster, type SpecId } from '@frp/shared';
import type { Profile, Rules } from './rules.ts';

/** Inscrit disponible, tel que le voient les règles. */
export interface Player {
  signupId: number;
  role: Role;
  /** null si les données de son personnage ont expiré. */
  classId: number | null;
  /** null pour une inscription d'avant ce choix. */
  spec: SpecId | null;
  /** « Peut-être » : placé après tous les présents. */
  maybe: boolean;
  /** Rang du groupe où il tenait déjà ce rôle la dernière fois. */
  previousGroup: number | null;
}

export interface Composition {
  roster: Roster;
  /** Vrai si au moins un joueur a retrouvé son groupe de la dernière fois. */
  hasReturned: boolean;
}

interface Group {
  seats: number;
  members: Player[];
}

const hasSeat = ({ seats, members }: Group) => members.length < seats;

/**
 * Complète une répartition : ceux qui sont déjà dans un groupe y restent. Chacun retrouve ensuite son
 * groupe de la dernière fois, puis les règles placent les autres ; le surplus est remplaçant. Les
 * présents passent avant les « peut-être » et, parmi chacun, les joueurs à placer avant les remplaçants.
 * Les mêmes `players`, dans le même ordre, donnent toujours le même résultat.
 */
export function compose(
  raidSize: number,
  roster: Roster,
  players: Player[],
  rules: Rules,
): Composition {
  const grouped = new Set(roster.groups.flatMap((g) => g.signupIds));
  const benched = new Set(roster.bench);
  const groups = roster.groups.map(
    ({ signupIds }, index): Group => ({
      // Le dernier groupe peut être incomplet.
      seats: Math.min(GROUP_SIZE, raidSize - index * GROUP_SIZE),
      members: players.filter((p) => signupIds.includes(p.signupId)),
    }),
  );
  /** Ont une place dans le raid, mais pas encore de groupe. */
  const seated: Player[] = [];
  const bench: Player[] = [];
  const inRaid = () => [...groups.flatMap((g) => g.members), ...seated];

  let hasReturned = false;

  const waiting = players.filter((p) => !grouped.has(p.signupId));
  const turns = [false, true].flatMap((maybe) =>
    [false, true].map((isBenched) =>
      waiting.filter((p) => p.maybe === maybe && benched.has(p.signupId) === isBenched),
    ),
  );
  for (const turn of turns) {
    const others: Player[] = [];
    for (const player of turn) {
      const previous = groups[player.previousGroup ?? -1];
      if (previous && hasSeat(previous) && inRaid().length < raidSize) {
        previous.members.push(player);
        hasReturned = true;
      } else others.push(player);
    }
    for (const player of byNeed(others, inRaid(), rules.counts)) {
      (inRaid().length < raidSize ? seated : bench).push(player);
    }
  }
  seatByRules(groups, seated, rules);

  const ids = (list: Player[]) => list.map((p) => p.signupId);
  const left = ids(bench);
  const result = {
    groups: roster.groups.map(({ name, signupIds }, index) => ({
      name,
      signupIds: [
        ...signupIds,
        ...ids(groups[index]?.members ?? []).filter((id) => !grouped.has(id)),
      ],
    })),
    bench: [
      ...roster.bench.filter((id) => left.includes(id)),
      ...left.filter((id) => !benched.has(id)),
    ],
  };
  return { roster: result, hasReturned };
}

/** Les rôles qui manquent d'abord, ceux en trop à la fin ; à égalité, dans l'ordre donné. */
function byNeed(players: Player[], inRaid: Player[], counts: Rules['counts']): Player[] {
  const taken: Record<Role, number> = { tank: 0, healer: 0, melee: 0, ranged: 0 };
  for (const { role } of inRaid) taken[role]++;
  const ranked = players.map((player) => {
    const { role } = player;
    const rank = taken[role]++;
    const { min, max } = counts[role] ?? { min: 0, max: Number.POSITIVE_INFINITY };
    return { player, turn: rank < min ? 0 : rank < max ? 1 : 2 };
  });
  return ranked.toSorted((a, b) => a.turn - b.turn).map(({ player }) => player);
}

const matches = ({ role, classIds, specs }: Profile, player: Player) =>
  (!role || player.role === role) &&
  (!classIds || (player.classId !== null && classIds.includes(player.classId))) &&
  (!specs || (player.spec !== null && specs.includes(player.spec)));

/** Respect des règles par un groupe ; celui d'une répartition est la somme de ses groupes. */
function score(members: Player[], { spread, together }: Rules): number {
  const count = (who: Profile) => members.filter((p) => matches(who, p)).length;
  let total = 0;
  for (const { who, weight } of Object.values(spread)) {
    const n = count(who);
    // Par paire : deux groupes de deux valent mieux qu'un groupe de trois et un d'un seul.
    total -= (weight * n * (n - 1)) / 2;
  }
  for (const { who, near, weight } of Object.values(together)) {
    if (count(near) > 0) total += weight * count(who);
  }
  return total;
}

/** Donne un groupe à chacun, puis échange des places tant que les règles y gagnent. */
function seatByRules(groups: Group[], players: Player[], rules: Rules) {
  const open = groupsNeeded(groups, players.length);
  const groupOf = new Map<Player, Group>();
  for (const player of players) {
    let best: { group: Group; gain: number } | null = null;
    for (const group of open.filter(hasSeat)) {
      const gain = score([...group.members, player], rules) - score(group.members, rules);
      if (!best || gain > best.gain) best = { group, gain };
    }
    if (!best) continue;
    best.group.members.push(player);
    groupOf.set(player, best.group);
  }

  /** Passe dans `to`, à la place de `other` ou sur une place libre, si les règles y gagnent. */
  function tryMove(player: Player, from: Group, to: Group, other: Player | null): boolean {
    const swap = (list: Player[], out: Player | null, into: Player | null) => [
      ...list.filter((p) => p !== out),
      ...(into ? [into] : []),
    ];
    const left = swap(from.members, player, other);
    const joined = swap(to.members, other, player);
    const before = score(from.members, rules) + score(to.members, rules);
    if (score(left, rules) + score(joined, rules) <= before) return false;
    from.members = left;
    to.members = joined;
    groupOf.set(player, to);
    if (other) groupOf.set(other, from);
    return true;
  }

  // Chaque échange améliore strictement le total : la boucle finit toujours.
  let improved = true;
  while (improved) {
    improved = false;
    for (const player of players) {
      for (const to of open) {
        const from = groupOf.get(player);
        if (!from || from === to) continue;
        // Seuls bougent les joueurs que les règles ont placés.
        const others = to.members.filter((p) => groupOf.has(p));
        const options = hasSeat(to) ? [null, ...others] : others;
        if (options.some((other) => tryMove(player, from, to, other))) improved = true;
      }
    }
  }
}

/** Groupes déjà entamés, puis les premiers vides, juste assez : un petit raid n'est pas éparpillé. */
function groupsNeeded(groups: Group[], players: number): Group[] {
  const started = groups.filter((g) => g.members.length > 0);
  let missing = started.reduce(
    (left, g) => left - Math.max(0, g.seats - g.members.length),
    players,
  );
  return groups.filter((group) => {
    if (group.members.length > 0) return true;
    if (missing <= 0) return false;
    missing -= group.seats;
    return true;
  });
}
