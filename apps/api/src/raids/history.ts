import { and, desc, eq, lt, lte, ne, notExists } from 'drizzle-orm';
import type { DbOrTx } from '../db/index.ts';
import {
  groupMembers,
  groups,
  raidLog,
  raidRunPlayers,
  raidRuns,
  raids,
  signupLog,
  signups,
} from '../db/schema.ts';
import type { RaidRow } from './access.ts';

/**
 * Le détail des changements d'avis de chacun est personnel, et ne sert qu'un temps. Les copies des raids,
 * elles, restent.
 */
export const LOG_DAYS = 730;

/** À appeler après un changement d'inscription. N'ajoute rien si la réponse et la spé sont les mêmes. */
export function logSignup(tx: DbOrTx, raidId: string, userId: number, now: Date) {
  const signup = tx
    .select({ attendance: signups.attendance, spec: signups.spec })
    .from(signups)
    .where(and(eq(signups.raidId, raidId), eq(signups.userId, userId)))
    .get();
  const state = signup ?? { attendance: null, spec: null };
  const last = tx
    .select()
    .from(signupLog)
    .where(and(eq(signupLog.raidId, raidId), eq(signupLog.userId, userId)))
    .orderBy(desc(signupLog.id))
    .get();
  if (last?.attendance === state.attendance && last.spec === state.spec) return;
  tx.insert(signupLog)
    .values({ raidId, userId, ...state, at: now })
    .run();
}

/** À appeler après un changement du raid. N'ajoute rien si date, statut et publication sont les mêmes. */
export function logRaid(tx: DbOrTx, raidId: string, now: Date) {
  const state = tx
    .select({
      startsAt: raids.startsAt,
      status: raids.status,
      rosterPublished: raids.rosterPublished,
    })
    .from(raids)
    .where(eq(raids.id, raidId))
    .get();
  if (!state) return;
  const last = tx
    .select()
    .from(raidLog)
    .where(eq(raidLog.raidId, raidId))
    .orderBy(desc(raidLog.id))
    .get();
  if (
    last?.startsAt.getTime() === state.startsAt.getTime() &&
    last.status === state.status &&
    last.rosterPublished === state.rosterPublished
  ) {
    return;
  }
  tx.insert(raidLog)
    .values({ raidId, ...state, at: now })
    .run();
}

/**
 * Copie les raids commencés qui ne l'ont pas encore été, ou seulement `raidId`. Les inscriptions
 * ferment à l'heure du raid : appelée avant chaque changement d'un gestionnaire, puis par l'entretien,
 * elle copie toujours le raid tel qu'il était à son heure, même si le serveur était arrêté.
 */
export function copyStartedRaids(tx: DbOrTx, now: Date, raidId?: string) {
  const copied = tx
    .select({ id: raidRuns.id })
    .from(raidRuns)
    .where(and(eq(raidRuns.raidId, raids.id), eq(raidRuns.startsAt, raids.startsAt)));
  const started = tx
    .select()
    .from(raids)
    .where(
      and(
        raidId === undefined ? undefined : eq(raids.id, raidId),
        lte(raids.startsAt, now),
        ne(raids.status, 'cancelled'),
        notExists(copied),
      ),
    )
    .all();
  for (const raid of started) copyRaid(tx, raid);
}

function copyRaid(tx: DbOrTx, raid: RaidRow) {
  const { id: raidId, startsAt, instance, raidSize, guildId, rosterPublished } = raid;
  const run = tx
    .insert(raidRuns)
    .values({ raidId, startsAt, instance, raidSize, guildId, rosterPublished })
    .returning({ id: raidRuns.id })
    .get();
  const players = tx
    .select({ signup: signups, member: groupMembers, group: groups })
    .from(signups)
    .leftJoin(groupMembers, eq(groupMembers.signupId, signups.id))
    .leftJoin(groups, eq(groups.id, groupMembers.groupId))
    .where(eq(signups.raidId, raidId))
    .all();
  if (players.length === 0) return;
  tx.insert(raidRunPlayers)
    .values(
      players.map(({ signup, member, group }) => ({
        runId: run.id,
        userId: signup.userId,
        characterId: signup.characterId,
        spec: signup.spec,
        attendance: signup.attendance,
        placement: group ? ('group' as const) : member ? ('bench' as const) : ('unplaced' as const),
        groupPosition: group?.position ?? null,
      })),
    )
    .run();
}

export function purgeLogs(db: DbOrTx, now: Date) {
  const oldest = new Date(now.getTime() - LOG_DAYS * 86_400_000);
  db.delete(signupLog).where(lt(signupLog.at, oldest)).run();
  db.delete(raidLog).where(lt(raidLog.at, oldest)).run();
}
