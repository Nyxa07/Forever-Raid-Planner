import { parisDay, raidWeekStart } from '@frp/shared';
import { and, asc, desc, eq, gte, inArray, lt, lte, ne, notExists } from 'drizzle-orm';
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

const DAY_MS = 86_400_000;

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
 * ferment à l'heure du raid : appelée avant chaque changement d'un gestionnaire, avant chaque bilan,
 * puis par l'entretien, elle copie toujours le raid tel qu'il était à son heure, même si le serveur
 * était arrêté.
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

/** Un raid non annulé tel qu'il était à son heure, avec ses inscrits, absents compris. */
export type HeldRaid = Run & { players: RunPlayer[] };
type Run = typeof raidRuns.$inferSelect;
type RunPlayer = typeof raidRunPlayers.$inferSelect;

/** Le mercredi qui ouvre la semaine de cette date. */
export const weekOf = (date: Date) => raidWeekStart(parisDay(date.toISOString()));

/** La copie prise à la date actuelle du raid. Décalé après son heure, il en a d'autres, à ignorer. */
const isCurrentRun = and(eq(raidRuns.raidId, raids.id), eq(raidRuns.startsAt, raids.startsAt));

/**
 * Raids dont l'heure est passée depuis `since`, chacun une seule fois, à sa date actuelle. Annulé, même
 * après son heure, un raid n'est que dans `cancelled`.
 */
function listPastRaids(tx: DbOrTx, since: Date, now: Date) {
  // L'entretien ne passe qu'une fois par jour : un raid tout juste passé compte déjà.
  copyStartedRaids(tx, now);
  const past = tx
    .select({ raid: raids, run: raidRuns })
    .from(raids)
    .leftJoin(raidRuns, isCurrentRun)
    .where(and(gte(raids.startsAt, since), lte(raids.startsAt, now)))
    .orderBy(asc(raids.startsAt))
    .all();
  return {
    held: past.flatMap(({ raid, run }) => (raid.status !== 'cancelled' && run ? [run] : [])),
    cancelled: past
      .filter(({ raid }) => raid.status === 'cancelled')
      .map(({ raid, run }) => {
        // Annulé avant son heure, un raid n'a pas de copie.
        const { startsAt, guildId } = run ?? raid;
        return { startsAt, guildId };
      }),
  };
}

/** Raids passés depuis `since` qui étaient réservés à cette guilde à leur heure. Pour les bilans. */
export function guildHistory(tx: DbOrTx, guildId: number, since: Date, now: Date) {
  const past = listPastRaids(tx, since, now);
  const held = past.held.filter((run) => run.guildId === guildId);
  return {
    held: withPlayers(tx, held),
    cancelled: past.cancelled.filter((raid) => raid.guildId === guildId),
  };
}

/**
 * Les `count` dernières semaines où un raid non annulé était réservé à cette guilde à son heure, aussi
 * anciennes soient-elles, de la plus récente à la plus ancienne. Il y en a moins si elle débute.
 */
export function lastRaidWeeks(tx: DbOrTx, guildId: number, count: number, now: Date) {
  copyStartedRaids(tx, now);
  const held = tx
    .select({ run: raidRuns })
    .from(raidRuns)
    .innerJoin(raids, isCurrentRun)
    .where(and(eq(raidRuns.guildId, guildId), ne(raids.status, 'cancelled')))
    .orderBy(desc(raidRuns.startsAt))
    .all()
    .map(({ run }) => run);
  return [...Map.groupBy(held, (run) => weekOf(run.startsAt))]
    .slice(0, count)
    .map(([start, runs]) => ({ start, held: withPlayers(tx, runs) }));
}

function withPlayers(tx: DbOrTx, runs: Run[]): HeldRaid[] {
  const ids = runs.map((run) => run.id);
  const players = tx.select().from(raidRunPlayers).where(inArray(raidRunPlayers.runId, ids)).all();
  const byRun = Map.groupBy(players, (player) => player.runId);
  return runs.map((run) => ({ ...run, players: byRun.get(run.id) ?? [] }));
}

/** Raids non annulés, passés depuis `since`, où ce joueur était inscrit ou s'est désisté. Pour son bilan. */
export function playerHistory(tx: DbOrTx, userId: number, since: Date, now: Date) {
  const { held } = listPastRaids(tx, since, now);
  const ids = held.map((run) => run.id);
  const mine = tx
    .select()
    .from(raidRunPlayers)
    .where(and(inArray(raidRunPlayers.runId, ids), eq(raidRunPlayers.userId, userId)))
    .all();
  const byRun = new Map(mine.map((player) => [player.runId, player]));
  return {
    /** Sa réponse et sa place à l'heure du raid, absent compris. */
    signedUp: held.flatMap((run) => {
      const player = byRun.get(run.id);
      return player ? [{ run, player }] : [];
    }),
    lateWithdrawals: lateWithdrawals(tx, userId, held),
  };
}

/** Raids que le joueur a quittés, ou refusés, dans les dernières 24 heures. */
function lateWithdrawals(tx: DbOrTx, userId: number, runs: Run[]): Run[] {
  const raidIds = runs.map((run) => run.raidId);
  const answers = tx
    .select()
    .from(signupLog)
    .where(and(inArray(signupLog.raidId, raidIds), eq(signupLog.userId, userId)))
    .orderBy(asc(signupLog.id))
    .all();
  const states = tx
    .select()
    .from(raidLog)
    .where(inArray(raidLog.raidId, raidIds))
    .orderBy(asc(raidLog.id))
    .all();
  const answersOf = Map.groupBy(answers, (answer) => answer.raidId);
  const statesOf = Map.groupBy(states, (state) => state.raidId);
  return runs.filter(
    ({ raidId, startsAt }) =>
      leftLate(startsAt, answersOf.get(raidId) ?? []) &&
      // La nouvelle date ne lui allait peut-être pas, ou il avait prévenu à temps pour l'ancienne.
      !movedLate(startsAt, statesOf.get(raidId) ?? []),
  );
}

const inLastDay = (at: Date, startsAt: Date) => startsAt.getTime() - at.getTime() < DAY_MS;

function leftLate(startsAt: Date, answers: (typeof signupLog.$inferSelect)[]): boolean {
  // Les inscriptions ferment à l'heure du raid : la dernière réponse est celle qu'il avait alors.
  const last = answers.at(-1)?.attendance ?? 'absent';
  // Une réponse vaut jusqu'à la suivante.
  const wasPresent = answers.some(
    ({ attendance }, index) =>
      attendance === 'present' && inLastDay(answers[index + 1]?.at ?? startsAt, startsAt),
  );
  return last === 'absent' && wasPresent;
}

/** Vrai si le raid est passé à sa date actuelle moins de 24 heures avant elle. */
function movedLate(startsAt: Date, states: (typeof raidLog.$inferSelect)[]): boolean {
  const previous = states.findLastIndex((state) => state.startsAt.getTime() !== startsAt.getTime());
  // Créé à cette date, même tard, il n'a pas été décalé. Les états suivants ne changent que le reste.
  if (previous === -1) return false;
  const move = states[previous + 1];
  return move !== undefined && inLastDay(move.at, startsAt);
}

export function purgeLogs(db: DbOrTx, now: Date) {
  const oldest = new Date(now.getTime() - LOG_DAYS * DAY_MS);
  db.delete(signupLog).where(lt(signupLog.at, oldest)).run();
  db.delete(raidLog).where(lt(raidLog.at, oldest)).run();
}
