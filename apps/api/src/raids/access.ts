import { and, eq, exists, inArray, sql } from 'drizzle-orm';
import { findGuildName } from '../characters/store.ts';
import type { DbOrTx } from '../db/index.ts';
import { characters, raidManagers, raids, signups } from '../db/schema.ts';
import { AppError, forbidden, notFound } from '../errors.ts';
import { guildRightsOf } from '../guilds/rights.ts';
import { webhookOf } from '../guilds/webhook.ts';

export type RaidRow = typeof raids.$inferSelect;
export type RaidAccess = ReturnType<typeof findRaid>;

/**
 * Raids du point de vue d'un utilisateur, avec ses droits et sa réponse. Seul endroit qui décide qui
 * est propriétaire, gestionnaire ou de la guilde du raid ; en SQL, pour que la liste des raids filtre
 * avec les mêmes règles.
 */
export function raidsSeenBy(db: DbOrTx, userId: number) {
  const isOwner = sql`(${raids.ownerId} = ${userId})`.mapWith(Boolean);
  const isManager = sql`(${isOwner} or ${raidManagers.userId} is not null)`.mapWith(Boolean);
  const isGuildmate = exists(
    db
      .select({ id: characters.id })
      .from(characters)
      .where(and(eq(characters.userId, userId), eq(characters.guildId, raids.guildId))),
  ).mapWith(Boolean);
  const query = db
    .select({ raid: raids, isOwner, isManager, isGuildmate, myAttendance: signups.attendance })
    .from(raids)
    .leftJoin(raidManagers, and(eq(raidManagers.raidId, raids.id), eq(raidManagers.userId, userId)))
    .leftJoin(signups, and(eq(signups.raidId, raids.id), eq(signups.userId, userId)))
    .$dynamic();
  return { query, isManager, isGuildmate };
}

/**
 * Un raid et les droits de l'utilisateur, ou 404. Un raid réservé à une guilde donne 403 aux autres,
 * sauf à ses gestionnaires et à ses inscrits, qui gardent l'accès même hors de la guilde.
 */
export function findRaid(db: DbOrTx, raidId: string, userId: number) {
  const access = raidsSeenBy(db, userId).query.where(eq(raids.id, raidId)).get();
  if (!access) throw notFound('Raid');
  const { raid, isManager, isGuildmate, myAttendance } = access;
  if (raid.guildId !== null && !isGuildmate && !isManager && myAttendance === null) {
    const name = findGuildName(db, raid.guildId);
    throw new AppError(
      403,
      'guild_only',
      `Ce raid est réservé à ${name ? `la guilde « ${name} »` : 'une guilde'}`,
    );
  }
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

/**
 * Vrai si l'utilisateur peut devenir propriétaire du raid : qui configure la guilde peut en reprendre
 * les raids, dont le propriétaire a pu perdre son rang, partir ou disparaître.
 */
export function canTakeOver(db: DbOrTx, { raid, isOwner }: RaidAccess, userId: number): boolean {
  if (isOwner || raid.guildId === null) return false;
  return guildRightsOf(db, userId).get(raid.guildId)?.canConfigure ?? false;
}

/**
 * Où l'utilisateur peut publier le raid sur Discord, et quand il y a été publié pour la dernière fois ;
 * null sinon. Gérer le raid ne suffit pas : qui a quitté la guilde n'écrit plus sur son Discord.
 */
export function findChannel(db: DbOrTx, { raid, isManager, isGuildmate }: RaidAccess) {
  if (raid.guildId === null || !isManager || !isGuildmate) return null;
  const webhook = webhookOf(db, raid.guildId);
  if (!webhook) return null;
  return { webhook, postedAt: raid.discordPostedTo === webhook.id ? raid.discordPostedAt : null };
}

/** Vrai si le personnage est inscrit à un raid que l'utilisateur gère. */
export function managesSignupOf(db: DbOrTx, userId: number, characterId: number): boolean {
  const { query, isManager } = raidsSeenBy(db, userId);
  const signedUp = db
    .select({ id: signups.raidId })
    .from(signups)
    .where(eq(signups.characterId, characterId));
  return !!query.where(and(isManager, inArray(raids.id, signedUp))).get();
}

export function hasStarted(startsAt: Date, now: Date): boolean {
  return startsAt.getTime() <= now.getTime();
}

/** Seul endroit qui décide de l'ouverture des inscriptions. */
export function signupsOpen(raid: RaidRow, now: Date): boolean {
  return raid.status === 'open' && !hasStarted(raid.startsAt, now);
}
