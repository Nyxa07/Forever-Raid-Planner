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
  withdrawSignup,
} from '../src/raids/commands.ts';
import { getRaid } from '../src/raids/queries.ts';
import {
  altSpec,
  CANCELLED_GUILD,
  FICTIONAL,
  fictionalMembers,
  GUILD,
  GUILDS,
  NEW_GUILD,
  OTHER_GUILD,
  PLAYERS,
  STOPPED_GUILD,
  UNSTEADY_GUILD,
} from './players.ts';

const DAY_MS = 86_400_000;
const daysAfter = (now: Date, days: number) => new Date(now.getTime() + days * DAY_MS);
const eveningAfter = (now: Date, days: number) =>
  fromParisInput(`${parisDay(daysAfter(now, days).toISOString())}T20:30`);
const hoursAfter = (startsAt: string, hours: number) =>
  new Date(Date.parse(startsAt) + hours * 3_600_000);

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
      return { ...player, userId };
    });
    if (isNew) {
      importPlayers(db, members, now, true);
      seedRaids(db, members, now);
    }
    importPlayers(db, members, now, false);
  })();
}

/** Enregistre personnages et rangs, tels qu'aux raids passés ou tels qu'ils sont. */
function importPlayers(db: Db, members: Member[], now: Date, past: boolean) {
  for (const { userId, characters, former } of members) {
    const played = past && former ? [former.character] : characters;
    importCharacters(db, userId, { characters: played, complete: true }, now);
  }
  // Leur rang, sans lequel personne ne pourrait créer les raids.
  for (const { id } of GUILDS) {
    const list = { members: fictionalMembers(id), complete: !past, asOf: now };
    importMembers(db, id, list, now);
  }
}

function seedRaids(db: Db, members: Member[], now: Date) {
  const idOf = (bnetId?: string) => members.find((m) => m.bnetId === bnetId)?.userId ?? 0;
  const master = idOf(GUILD_MASTER);
  const officer = idOf(OFFICER);
  function named(pseudo: string): Member {
    const member = members.find((m) => m.pseudo === pseudo);
    if (!member) throw new Error(`joueur fictif inconnu : ${pseudo}`);
    return member;
  }

  /** Inscrit un joueur avec son personnage de la guilde du raid, ou le principal à un raid ouvert. */
  function signUp(
    raidId: string,
    guildId: number | null,
    member: Member,
    attendance: Attendance,
    at: Date,
  ) {
    const { userId, main, characters, comment, former } = member;
    const character =
      former?.character ??
      (guildId === null ? main : characters.find(({ guild }) => guild?.id === guildId));
    const spec =
      former?.spec ?? (character === main ? member.spec : character && altSpec(character));
    if (!character || !spec) return;
    saveSignup(db, raidId, userId, { characterId: character.id, spec, attendance, comment }, at);
  }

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
    // Ceux qui ont changé depuis venaient à chaque raid de la guilde, et n'ont répondu à aucun à venir.
    const didCome = raid.guildId === GUILD.id && Date.parse(raid.startsAt) < now.getTime();
    for (const member of members) {
      const attendance = member.former ? didCome && 'present' : answer(member);
      if (attendance) signUp(id, raid.guildId, member, attendance, at);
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

  /** Ouvre un raid passé et compose ses groupes, trois jours avant son heure. */
  function openPast(
    daysAgo: number,
    ownerId: number,
    input: Partial<RaidInput>,
    answer: Answer,
    published = true,
  ) {
    const startsAt = eveningAfter(now, -daysAgo);
    const at = daysAfter(now, -daysAgo - 3);
    const id = open(ownerId, { ...input, startsAt }, answer, at);
    compose(id, ownerId, published, at);
    return { id, startsAt, at };
  }
  const cancel = (id: string, ownerId: number, at: Date) =>
    updateRaid(db, id, ownerId, { status: 'cancelled' }, at);

  // Les semaines d'avant, pour les bilans de la guilde et de chacun. Un joueur sur trois passe son tour.
  const inTurn =
    (turn: number): Answer =>
    (member) =>
      (members.indexOf(member) + turn) % 3 === 0 ? null : member.attendance;
  const hyjal = { title: "Sommet d'Hyjal" };
  const depths = { ...small, title: 'Profondeurs des Saisons' };
  const onyxia = { title: "Repaire d'Onyxia", instance: 'onyxia', raidSize: 40 } as const;
  openPast(8, officer, hyjal, asProfile);
  openPast(12, officer, depths, only(1, 2, 2, 2));
  openPast(15, officer, hyjal, inTurn(1));
  openPast(24, officer, depths, only(2, 2, 2, 2), false);
  openPast(29, officer, hyjal, inTurn(1));
  openPast(36, officer, onyxia, unlessAbsent);
  openPast(43, officer, hyjal, only(1, 3, 4, 6));

  // Annulés, l'un la veille, l'autre le lendemain.
  const dropped = openPast(17, officer, { title: 'Hyjal, annulé la veille' }, asProfile);
  cancel(dropped.id, officer, hoursAfter(dropped.startsAt, -24));
  const undoneInput = { ...depths, title: 'Profondeurs, annulées après coup' };
  const undone = openPast(31, officer, undoneInput, only(2, 2, 2, 2));
  cancel(undone.id, officer, hoursAfter(undone.startsAt, 14));

  // Ouvert à tous une fois passé : il compte toujours pour la guilde.
  const sharedInput = { ...depths, title: 'Profondeurs, ouvertes après coup' };
  const shared = openPast(38, officer, sharedInput, only(2, 2, 2, 1));
  updateRaid(db, shared.id, officer, { guildId: null }, hoursAfter(shared.startsAt, 14));

  // Décalé au lendemain, après son heure : un seul raid, et le retrait qui suit est excusé.
  const moved = openPast(23, officer, { title: 'Hyjal, décalé au lendemain' }, inTurn(2));
  signUp(moved.id, GUILD.id, named('Comète'), 'present', moved.at);
  const startsAt = eveningAfter(now, -22);
  updateRaid(db, moved.id, officer, { startsAt }, hoursAfter(startsAt, -6));
  withdrawSignup(db, moved.id, named('Comète').userId, hoursAfter(startsAt, -3));

  // Un raid ouvert : le GM y vient avec son second personnage. Trois joueurs se retirent dans les
  // dernières heures, dont une qui se réinscrit.
  const discoveryInput = { ...small, title: 'Soirée découverte, déjà passée', guildId: null };
  const discovery = openPast(10, officer, discoveryInput, only(2, 2, 2, 2));
  const second = named('Brisefer').characters[1]?.id ?? 0;
  const asHealer = { characterId: second, spec: 'priest-holy', comment: '' } as const;
  saveSignup(db, discovery.id, master, { ...asHealer, attendance: 'present' }, discovery.at);
  for (const pseudo of ['Élowën', 'Dodo', 'Comète']) {
    signUp(discovery.id, null, named(pseudo), 'present', discovery.at);
    withdrawSignup(db, discovery.id, named(pseudo).userId, hoursAfter(discovery.startsAt, -5));
  }
  signUp(discovery.id, null, named('Comète'), 'present', hoursAfter(discovery.startsAt, -2));

  // Chaque autre guilde montre un état de l'onglet Activité : voir `hint`, dans `players.ts`.
  const otherMaster = idOf(OTHER_GUILD_MASTER);
  const rare = { ...depths, guildId: OTHER_GUILD.id };
  for (const daysAgo of [8, 29, 50, 71]) {
    const missesOlder: Answer = ({ pseudo }) =>
      pseudo === 'Épine' && daysAgo > 30 ? null : 'present';
    openPast(daysAgo, otherMaster, rare, missesOlder, false);
  }
  const leader = named('Griffes').userId;
  const five = { title: 'Soirée à cinq', instance: 'other', raidSize: 5 } as const;
  const runs = (guildId: number, daysAgo: number[], answer: Answer = () => 'present') =>
    daysAgo.map((days) => openPast(days, leader, { ...five, guildId }, answer));
  runs(NEW_GUILD.id, [9, 16]);
  runs(UNSTEADY_GUILD.id, [9, 23], (member) => (members.indexOf(member) % 2 ? 'present' : null));
  runs(UNSTEADY_GUILD.id, [16, 30], (member) => (members.indexOf(member) % 2 ? null : 'present'));
  const longAgo = [65, 72, 79, 86];
  runs(STOPPED_GUILD.id, longAgo);
  runs(CANCELLED_GUILD.id, longAgo);
  for (const { id, startsAt } of runs(CANCELLED_GUILD.id, [10, 24])) {
    cancel(id, leader, hoursAfter(startsAt, -24));
  }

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
