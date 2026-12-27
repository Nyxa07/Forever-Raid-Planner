import { createHash, randomBytes } from 'node:crypto';
import { and, eq, gt } from 'drizzle-orm';
import { RETENTION_DAYS } from '../blizzard/retention.ts';
import type { Db } from '../db/index.ts';
import { sessions, users } from '../db/schema.ts';

/** Le BattleTag est effacé à la fin de ce délai : la session expire en même temps. */
export const SESSION_DAYS = RETENTION_DAYS;

export type UserRow = typeof users.$inferSelect;

const hash = (token: string) => createHash('sha256').update(token).digest('hex');

export function createSession(db: Db, userId: number, now: Date): string {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(now.getTime() + SESSION_DAYS * 86_400_000);
  db.insert(sessions)
    .values({ tokenHash: hash(token), userId, expiresAt })
    .run();
  return token;
}

export function findSessionUser(db: Db, token: string, now: Date): UserRow | null {
  const row = db
    .select({ user: users })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, hash(token)), gt(sessions.expiresAt, now)))
    .get();
  return row?.user ?? null;
}

export function deleteSession(db: Db, token: string) {
  db.delete(sessions)
    .where(eq(sessions.tokenHash, hash(token)))
    .run();
}

export function upsertUser(db: Db, bnetId: string, battletag: string, now: Date): UserRow {
  return db
    .insert(users)
    .values({ bnetId, battletag, lastLoginAt: now })
    .onConflictDoUpdate({ target: users.bnetId, set: { battletag, lastLoginAt: now } })
    .returning()
    .get();
}

/** Nom montré aux autres joueurs : le numéro du BattleTag permettrait d'ajouter la personne en ami. */
export function displayName(user: Pick<UserRow, 'battletag'>): string {
  return user.battletag?.split('#')[0] || 'Joueur';
}
