import {
  fromParisInput,
  type RaidDetail,
  type RaidSummary,
  type Roster,
  raidWeekStart,
  SPECS,
} from '@frp/shared';
import { and, count, eq, gt, gte, inArray, isNotNull, lte, or, sql } from 'drizzle-orm';
import { displayName } from '../auth/sessions.ts';
import { sheetViewer } from '../characters/sheet.ts';
import { findGuildName, toCharacterDto } from '../characters/store.ts';
import type { DbOrTx } from '../db/index.ts';
import {
  characters,
  groupMembers,
  groups,
  guilds,
  raidManagers,
  raids,
  signups,
  users,
} from '../db/schema.ts';
import {
  canTakeOver,
  findChannel,
  findRaid,
  type RaidAccess,
  type RaidRow,
  raidsSeenBy,
  signupsOpen,
} from './access.ts';

const LISTED_AFTER_MS = 30 * 86_400_000;

type RoleCounts = RaidSummary['presentByRole'];
const nobody = (): RoleCounts => ({ tank: 0, healer: 0, melee: 0, ranged: 0 });

function presentByRole(db: DbOrTx, raidIds: string[]): Map<string, RoleCounts> {
  const counts = new Map(raidIds.map((id) => [id, nobody()]));
  const rows = db
    .select({ raidId: signups.raidId, spec: signups.spec, total: count() })
    .from(signups)
    .where(and(inArray(signups.raidId, raidIds), eq(signups.attendance, 'present')))
    .groupBy(signups.raidId, signups.spec)
    .all();
  for (const { raidId, spec, total } of rows) {
    const raid = counts.get(raidId);
    if (raid) raid[SPECS[spec].role] += total;
  }
  return counts;
}

function toSummaries(db: DbOrTx, list: RaidAccess[], now: Date): RaidSummary[] {
  const counts = presentByRole(
    db,
    list.map(({ raid }) => raid.id),
  );
  return list.map(({ raid, isManager, myAttendance }) => ({
    id: raid.id,
    title: raid.title,
    instance: raid.instance,
    startsAt: raid.startsAt.toISOString(),
    raidSize: raid.raidSize,
    status: raid.status,
    signupsOpen: signupsOpen(raid, now),
    presentByRole: counts.get(raid.id) ?? nobody(),
    isManager,
    myAttendance,
  }));
}

/**
 * Raids gérés ou rejoints, et raids de ses guildes depuis le début de la semaine : à venir du plus
 * proche au plus lointain, puis passés récents.
 */
export function listRaids(db: DbOrTx, userId: number, now: Date): RaidSummary[] {
  const { query, isManager, isGuildmate } = raidsSeenBy(db, userId);
  const week = raidWeekStart(now.toISOString());
  const weekStartsAt = new Date(fromParisInput(`${week}T00:00`));
  const list = query
    .where(
      and(
        gt(raids.startsAt, new Date(now.getTime() - LISTED_AFTER_MS)),
        or(isManager, isNotNull(signups.id), and(isGuildmate, gte(raids.startsAt, weekStartsAt))),
      ),
    )
    .orderBy(lte(raids.startsAt, now), sql`abs(${raids.startsAt} - ${now.getTime()})`)
    .all();
  return toSummaries(db, list, now);
}

export function getRaid(db: DbOrTx, raidId: string, userId: number, now: Date): RaidDetail {
  const access = findRaid(db, raidId, userId);
  const { raid, isOwner, isManager } = access;
  const channel = findChannel(db, access);
  const [summary] = toSummaries(db, [access], now) as [RaidSummary];
  return {
    ...summary,
    description: raid.description,
    guildId: raid.guildId,
    guildName: raid.guildId === null ? null : findGuildName(db, raid.guildId),
    isOwner,
    canTakeOver: canTakeOver(db, access, userId),
    managers: listManagers(db, raid),
    signups: listSignups(db, access, userId),
    discord: channel && { postedAt: channel.postedAt?.toISOString() ?? null },
    rosterPublished: raid.rosterPublished,
    roster:
      isManager || raid.rosterPublished
        ? { ...getRoster(db, raidId), version: raid.rosterVersion }
        : null,
  };
}

function listManagers(db: DbOrTx, raid: RaidRow): RaidDetail['managers'] {
  const isOwner = eq(users.id, raid.ownerId);
  const named = db
    .select({ id: raidManagers.userId })
    .from(raidManagers)
    .where(eq(raidManagers.raidId, raid.id));
  return db
    .select({ user: users })
    .from(users)
    .where(or(isOwner, inArray(users.id, named)))
    .orderBy(sql`${isOwner} desc`, users.id)
    .all()
    .map(({ user }) => ({
      userId: user.id,
      name: displayName(user),
      isOwner: user.id === raid.ownerId,
    }));
}

function listSignups(
  db: DbOrTx,
  { raid, isManager }: RaidAccess,
  userId: number,
): RaidDetail['signups'] {
  const canView = sheetViewer(db, userId);
  return db
    .select({ signup: signups, user: users, character: characters, guild: guilds })
    .from(signups)
    .innerJoin(users, eq(users.id, signups.userId))
    .leftJoin(characters, eq(characters.id, signups.characterId))
    .leftJoin(guilds, eq(guilds.id, characters.guildId))
    .where(eq(signups.raidId, raid.id))
    .orderBy(signups.id)
    .all()
    .map(({ signup, user, character, guild }) => ({
      id: signup.id,
      userId: signup.userId,
      playerName: displayName(user),
      character: character && toCharacterDto(character, guild),
      sheetVisible: character !== null && (isManager || canView(character)),
      spec: signup.spec,
      role: SPECS[signup.spec].role,
      attendance: signup.attendance,
      comment: signup.comment,
      updatedAt: signup.updatedAt.toISOString(),
    }));
}

export function getRoster(db: DbOrTx, raidId: string): Roster {
  const members = db
    .select({ signupId: groupMembers.signupId, groupId: groupMembers.groupId })
    .from(groupMembers)
    .innerJoin(signups, eq(signups.id, groupMembers.signupId))
    .where(eq(signups.raidId, raidId))
    .orderBy(groupMembers.position)
    .all();
  const placedIn = (groupId: number | null) =>
    members.filter((m) => m.groupId === groupId).map((m) => m.signupId);
  return {
    groups: db
      .select()
      .from(groups)
      .where(eq(groups.raidId, raidId))
      .orderBy(groups.position)
      .all()
      .map(({ id, name }) => ({ name, signupIds: placedIn(id) })),
    bench: placedIn(null),
  };
}
