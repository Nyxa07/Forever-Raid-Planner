import {
  fromParisInput,
  parisDay,
  type RaidDetail,
  type RaidSummary,
  type Roster,
  raidWeekStart,
} from '@frp/shared';
import { and, count, eq, gt, gte, inArray, isNotNull, lte, or, sql } from 'drizzle-orm';
import { displayName } from '../auth/sessions.ts';
import { equipmentUnavailable } from '../characters/equipment.ts';
import { findGuildName, toCharacterDto } from '../characters/store.ts';
import type { DbOrTx } from '../db/index.ts';
import {
  characters,
  groupMembers,
  groups,
  raidManagers,
  raids,
  signups,
  users,
} from '../db/schema.ts';
import { forbidden, notFound } from '../errors.ts';
import { findRaid, type RaidAccess, type RaidRow, raidsSeenBy, signupsOpen } from './access.ts';

const LISTED_AFTER_MS = 30 * 86_400_000;

type RoleCounts = RaidSummary['presentByRole'];

function presentByRole(db: DbOrTx, raidIds: string[]): Map<string, RoleCounts> {
  const counts = new Map(raidIds.map((id) => [id, { tank: 0, healer: 0, dps: 0 }]));
  const rows = db
    .select({ raidId: signups.raidId, role: signups.role, total: count() })
    .from(signups)
    .where(and(inArray(signups.raidId, raidIds), eq(signups.attendance, 'present')))
    .groupBy(signups.raidId, signups.role)
    .all();
  for (const { raidId, role, total } of rows) {
    const raid = counts.get(raidId);
    if (raid) raid[role] = total;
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
    presentByRole: counts.get(raid.id) ?? { tank: 0, healer: 0, dps: 0 },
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
  const week = raidWeekStart(parisDay(now.toISOString()));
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
  const [summary] = toSummaries(db, [access], now) as [RaidSummary];
  return {
    ...summary,
    description: raid.description,
    guildId: raid.guildId,
    guildName: raid.guildId === null ? null : findGuildName(db, raid.guildId),
    isOwner,
    managers: listManagers(db, raid),
    signups: listSignups(db, raidId),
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

function listSignups(db: DbOrTx, raidId: string): RaidDetail['signups'] {
  return db
    .select({ signup: signups, user: users, character: characters })
    .from(signups)
    .innerJoin(users, eq(users.id, signups.userId))
    .leftJoin(characters, eq(characters.id, signups.characterId))
    .where(eq(signups.raidId, raidId))
    .orderBy(signups.id)
    .all()
    .map(({ signup, user, character }) => ({
      id: signup.id,
      userId: signup.userId,
      playerName: displayName(user),
      character: character && toCharacterDto(character),
      role: signup.role,
      attendance: signup.attendance,
      comment: signup.comment,
      updatedAt: signup.updatedAt.toISOString(),
    }));
}

function getRoster(db: DbOrTx, raidId: string): Roster {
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

/** Personnage dont l'utilisateur peut voir l'équipement : le sien, ou tous s'il gère le raid. */
export function getInspectableSlug(
  db: DbOrTx,
  raidId: string,
  signupId: number,
  userId: number,
): string {
  const { isManager } = findRaid(db, raidId, userId);
  const signup = db
    .select({ userId: signups.userId, slug: characters.slug })
    .from(signups)
    .leftJoin(characters, eq(characters.id, signups.characterId))
    .where(and(eq(signups.id, signupId), eq(signups.raidId, raidId)))
    .get();
  if (!signup) throw notFound('Inscription');
  if (!isManager && signup.userId !== userId) throw forbidden();
  if (!signup.slug) throw equipmentUnavailable();
  return signup.slug;
}
