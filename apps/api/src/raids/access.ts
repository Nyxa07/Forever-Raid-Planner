import { and, eq, sql } from 'drizzle-orm';
import type { DbOrTx } from '../db/index.ts';
import { raidManagers, raids, signups } from '../db/schema.ts';
import { forbidden, notFound } from '../errors.ts';

export type RaidRow = typeof raids.$inferSelect;
export type RaidAccess = ReturnType<typeof findRaid>;

/**
 * Raids du point de vue d'un utilisateur, avec ses droits et sa réponse. Seul endroit qui décide qui
 * est propriétaire ou gestionnaire ; en SQL, pour que la liste des raids filtre avec la même règle.
 */
export function raidsSeenBy(db: DbOrTx, userId: number) {
  const isOwner = sql`(${raids.ownerId} = ${userId})`.mapWith(Boolean);
  const isManager = sql`(${isOwner} or ${raidManagers.userId} is not null)`.mapWith(Boolean);
  const query = db
    .select({ raid: raids, isOwner, isManager, myAttendance: signups.attendance })
    .from(raids)
    .leftJoin(raidManagers, and(eq(raidManagers.raidId, raids.id), eq(raidManagers.userId, userId)))
    .leftJoin(signups, and(eq(signups.raidId, raids.id), eq(signups.userId, userId)))
    .$dynamic();
  return { query, isManager };
}

/** Un raid et les droits de l'utilisateur, ou 404. */
export function findRaid(db: DbOrTx, raidId: string, userId: number) {
  const access = raidsSeenBy(db, userId).query.where(eq(raids.id, raidId)).get();
  if (!access) throw notFound('Raid');
  return access;
}

/** Le raid si l'utilisateur le gère, ou 403. */
export function findManagedRaid(db: DbOrTx, raidId: string, userId: number): RaidRow {
  const { raid, isManager } = findRaid(db, raidId, userId);
  if (!isManager) throw forbidden();
  return raid;
}

/** Le raid si l'utilisateur en est propriétaire, ou 403. */
export function findOwnedRaid(db: DbOrTx, raidId: string, userId: number): RaidRow {
  const { raid, isOwner } = findRaid(db, raidId, userId);
  if (!isOwner) throw forbidden('Action réservée au propriétaire du raid');
  return raid;
}

export function hasStarted(startsAt: Date, now: Date): boolean {
  return startsAt.getTime() <= now.getTime();
}

/** Seul endroit qui décide de l'ouverture des inscriptions. */
export function signupsOpen(raid: RaidRow, now: Date): boolean {
  return raid.status === 'open' && !hasStarted(raid.startsAt, now);
}
