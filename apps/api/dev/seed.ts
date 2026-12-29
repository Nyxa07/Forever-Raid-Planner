import {
  type Attendance,
  fromParisInput,
  groupCount,
  parisDay,
  type RaidInput,
  ROLES,
} from '@frp/shared';
import { eq, notLike } from 'drizzle-orm';
import { upsertUser } from '../src/auth/sessions.ts';
import { importCharacters, importMembers } from '../src/characters/store.ts';
import type { Db } from '../src/db/index.ts';
import { raidManagers, raids, users } from '../src/db/schema.ts';
import {
  createRaid,
  publishRoster,
  saveRoster,
  saveSignup,
  updateRaid,
} from '../src/raids/commands.ts';
import { getRaid } from '../src/raids/queries.ts';
import { FICTIONAL, fictionalMembers, GUILD, OTHER_GUILD, PLAYERS } from './players.ts';

const DAY_MS = 86_400_000;
const daysAfter = (now: Date, days: number) => new Date(now.getTime() + days * DAY_MS);
const eveningAfter = (now: Date, days: number) =>
  fromParisInput(`${parisDay(daysAfter(now, days).toISOString())}T20:30`);

/** Le GM, dont les vrais comptes gèrent aussi les raids, et un officier. */
const [GUILD_MASTER, OFFICER] = PLAYERS.map((player) => player.bnetId) as [string, string];
const OTHER_GUILD_MASTER = PLAYERS.find(({ main }) => main.guild === OTHER_GUILD)?.bnetId;

type Member = (typeof PLAYERS)[number] & { userId: number };
type Answer = (member: Member) => Attendance | null;

/**
 * Remplit une base neuve par les mêmes règles que l'API. Ensuite, reconnecte seulement les joueurs :
 * leurs données suivent le code et n'expirent pas, et les raids restent tels qu'on les a laissés.
 */
export function seed(db: Db, now: Date) {
  // Tout ou rien : une base à moitié remplie ne serait plus jamais complétée.
  db.$client.transaction(() => {
    const isNew = db.select({ id: users.id }).from(users).get() === undefined;
    const members = PLAYERS.map((player) => {
      const { id: userId } = upsertUser(db, player.bnetId, player.battletag, now);
      importCharacters(db, userId, { characters: player.characters, complete: true }, now);
      return { ...player, userId };
    });
    // Leur rang, sans lequel personne ne pourrait créer les raids.
    for (const { id } of [GUILD, OTHER_GUILD]) {
      importMembers(db, id, { members: fictionalMembers(id), complete: true, asOf: now }, now);
    }
    if (isNew) seedRaids(db, members, now);
  })();
}

function seedRaids(db: Db, members: Member[], now: Date) {
  const idOf = (bnetId?: string) => members.find((m) => m.bnetId === bnetId)?.userId ?? 0;
  const master = idOf(GUILD_MASTER);
  const officer = idOf(OFFICER);

  /** Crée un raid et y inscrit ceux qui répondent parmi les joueurs qui le voient. */
  function open(ownerId: number, input: Partial<RaidInput>, answer: Answer, at = now): string {
    const raid = {
      title: '',
      instance: 'hyjal-summit',
      startsAt: eveningAfter(now, 5),
      raidSize: 20,
      description: '',
      guildId: GUILD.id,
      ...input,
    } satisfies RaidInput;
    const id = createRaid(db, ownerId, raid, at);
    for (const member of members) {
      const attendance = answer(member);
      const invited = raid.guildId === null || raid.guildId === member.main.guild?.id;
      if (!invited || !member.spec || !attendance) continue;
      const { userId, main, spec, comment } = member;
      saveSignup(db, id, userId, { characterId: main.id, spec, attendance, comment }, at);
    }
    return id;
  }

  /** Répartit les présents rôle par rôle, un groupe après l'autre ; le surplus est remplaçant. */
  function compose(raidId: string, ownerId: number, published: boolean, at = now) {
    const { raidSize, signups, roster } = getRaid(db, raidId, ownerId, now);
    const ids = (attendance: Attendance) =>
      signups
        .filter((s) => s.attendance === attendance)
        .toSorted((a, b) => ROLES.indexOf(a.role) - ROLES.indexOf(b.role))
        .map((s) => s.id);
    const present = ids('present');
    const count = groupCount(raidSize);
    const groups = Array.from({ length: count }, (_, index) => ({
      name: `Groupe ${index + 1}`,
      signupIds: present.slice(0, raidSize).filter((_, i) => i % count === index),
    }));
    const bench = [...present.slice(raidSize), ...ids('maybe')];
    saveRoster(db, raidId, ownerId, { groups, bench, version: roster?.version ?? 0 }, at);
    publishRoster(db, raidId, ownerId, published, at);
  }

  const asProfile: Answer = (member) => member.attendance;
  const unlessAbsent: Answer = ({ attendance }) => (attendance === 'absent' ? 'absent' : 'present');
  /** Les premiers de chaque rôle, dans l'ordre des joueurs. */
  const only =
    (tank: number, healer: number, melee: number, ranged: number): Answer =>
    (member) => {
      const limit = member.role ? { tank, healer, melee, ranged }[member.role] : 0;
      const sameRole = members.filter((m) => m.role === member.role);
      return sameRole.indexOf(member) < limit ? 'present' : null;
    };

  // Gérés aussi par les vrais comptes : à composer, en brouillon, et déjà passé.
  open(
    master,
    {
      title: "Sommet d'Hyjal du soir",
      description: 'Invitations dès 20 h 15.\nPrévoir potions et résistance au feu.',
    },
    asProfile,
  );
  const draft = {
    title: 'Onyxia, toute la guilde',
    instance: 'onyxia',
    raidSize: 40,
    startsAt: eveningAfter(now, 12),
  } as const;
  compose(open(master, draft, unlessAbsent), master, false);
  const past = { title: 'Hyjal, première visite', startsAt: eveningAfter(now, -3) };
  const before = daysAfter(now, -10);
  compose(open(master, past, asProfile, before), master, true, before);

  // Vus en simple membre : publié, complet, annulé.
  const small = { instance: 'barrow-deeps', raidSize: 10 } as const;
  const published = {
    ...small,
    title: 'Profondeurs des Saisons',
    startsAt: eveningAfter(now, 2),
  };
  compose(open(officer, published, only(2, 2, 2, 3)), officer, true);
  const full = { ...small, title: 'Profondeurs, déjà complet', startsAt: eveningAfter(now, 1) };
  const fullId = open(officer, full, only(2, 3, 2, 3));
  updateRaid(db, fullId, officer, { status: 'closed' }, now);
  const cancelled = { title: 'Hyjal, reporté', startsAt: eveningAfter(now, 3) };
  const cancelledId = open(officer, cancelled, only(1, 2, 2, 2));
  updateRaid(db, cancelledId, officer, { status: 'cancelled' }, now);

  // Hors de l'accueil : accessible par son lien, et réservé à l'autre guilde.
  const byLink = {
    ...small,
    title: 'Soirée découverte, ouverte à tous',
    startsAt: eveningAfter(now, 7),
    guildId: null,
  };
  open(officer, byLink, only(1, 1, 1, 2));
  const elsewhere = {
    title: 'Hyjal, réservé à une autre guilde',
    startsAt: eveningAfter(now, 4),
    guildId: OTHER_GUILD.id,
  };
  open(idOf(OTHER_GUILD_MASTER), elsewhere, unlessAbsent);
}

/** Les vrais comptes gèrent les raids du GM : ils voient ainsi l'app des deux côtés. */
export function shareRaidsWithRealAccounts(db: Db) {
  const accounts = db
    .select({ userId: users.id })
    .from(users)
    .where(notLike(users.bnetId, `${FICTIONAL}%`))
    .all();
  const shared = db
    .select({ raidId: raids.id })
    .from(raids)
    .innerJoin(users, eq(users.id, raids.ownerId))
    .where(eq(users.bnetId, GUILD_MASTER))
    .all();
  const rows = accounts.flatMap(({ userId }) => shared.map(({ raidId }) => ({ raidId, userId })));
  if (rows.length > 0) db.insert(raidManagers).values(rows).onConflictDoNothing().run();
}
