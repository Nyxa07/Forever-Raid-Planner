import {
  ACTIVITY_WEEKS,
  addDays,
  CORE_WEEKS,
  fromParisInput,
  type GuildActivity,
  type PlayerActivity,
  parisDay,
  type Role,
  raidWeekStart,
  SPECS,
} from '@frp/shared';
import { and, asc, eq, gte, inArray, lte, ne } from 'drizzle-orm';
import { displayName } from '../auth/sessions.ts';
import { toCharacterDto } from '../characters/store.ts';
import type { Db, DbOrTx } from '../db/index.ts';
import { characters, raidRunPlayers, raidRuns, raids, signupLog, users } from '../db/schema.ts';
import { notFound } from '../errors.ts';
import { guildRightsOf } from '../guilds/rights.ts';
import { copyStartedRaids } from '../raids/history.ts';
import { RAID_RULES, rulesFor } from '../raids/rules.ts';

const DAY_MS = 86_400_000;

const weekOf = (date: Date) => raidWeekStart(parisDay(date.toISOString()));

/** Début des semaines du bilan, de celle en cours à la plus ancienne. */
const weeksUntil = (now: Date) =>
  Array.from({ length: ACTIVITY_WEEKS }, (_, index) => addDays(weekOf(now), -7 * index));

/** Raids du bilan : ceux des dernières semaines dont l'heure est passée, à leur date actuelle. */
function inPeriod(now: Date) {
  const start = fromParisInput(`${weeksUntil(now).at(-1)}T00:00`);
  return and(gte(raids.startsAt, new Date(start)), lte(raids.startsAt, now));
}

/** La copie prise à la date actuelle du raid. Décalé après son heure, il en a d'autres, à ignorer. */
const isCurrentRun = and(eq(raidRuns.raidId, raids.id), eq(raidRuns.startsAt, raids.startsAt));

/** Un raid non annulé tel qu'il était à son heure, et ses inscrits présents. */
type Run = ReturnType<typeof withPresent>[number];

function withPresent(tx: DbOrTx, runs: (typeof raidRuns.$inferSelect)[]) {
  const ids = runs.map((run) => run.id);
  const players = tx
    .select()
    .from(raidRunPlayers)
    .where(and(inArray(raidRunPlayers.runId, ids), eq(raidRunPlayers.attendance, 'present')))
    .all();
  const byRun = Map.groupBy(players, (player) => player.runId);
  return runs.map((run) => ({ ...run, present: byRun.get(run.id) ?? [] }));
}

function fillOf(runs: Run[]): GuildActivity['fill'] {
  return [...Map.groupBy(runs, (run) => run.instance)]
    .map(([instance, runs]) => {
      const total = runs.reduce((sum, { present, raidSize }) => sum + present.length / raidSize, 0);
      return { instance, raids: runs.length, average: total / runs.length };
    })
    .sort((a, b) => b.raids - a.raids);
}

/** Vrai si le raid avait moins de présents de ce rôle que la proposition de groupes n'en conseille. */
function lacks(role: Role, { instance, present, raidSize }: Run): boolean {
  const advised = rulesFor(raidSize, RAID_RULES[instance]).counts[role]?.min ?? 0;
  return present.filter(({ spec }) => SPECS[spec].role === role).length < advised;
}

/**
 * Membres actuels inscrits présents presque chaque semaine de raids. Compter par semaine ne pénalise
 * personne quand deux raids ont lieu le même soir.
 */
function coreOf(tx: DbOrTx, guildId: number, runs: Run[]): GuildActivity['core'] {
  const weeks = [...Map.groupBy(runs, (run) => weekOf(run.startsAt))]
    .sort(([a], [b]) => b.localeCompare(a))
    .slice(0, CORE_WEEKS.counted);
  if (weeks.length < CORE_WEEKS.counted) return null;
  const weeksOf = new Map<number, number>();
  for (const [, runs] of weeks) {
    const present = new Set(runs.flatMap((run) => run.present.map((player) => player.userId)));
    for (const userId of present) weeksOf.set(userId, (weeksOf.get(userId) ?? 0) + 1);
  }
  const regulars = [...weeksOf]
    .filter(([, count]) => count >= CORE_WEEKS.needed)
    .map(([userId]) => userId);
  const members = tx
    .select({ id: characters.userId })
    .from(characters)
    .where(eq(characters.guildId, guildId));
  return tx
    .select()
    .from(users)
    .where(and(inArray(users.id, regulars), inArray(users.id, members)))
    .all()
    .map((user) => ({ userId: user.id, name: displayName(user) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
}

/** Bilan des raids d'une guilde, pour ses membres actuels seulement. */
export function getGuildActivity(
  db: Db,
  guildId: number,
  userId: number,
  now: Date,
): GuildActivity {
  return db.transaction((tx) => {
    if (!guildRightsOf(tx, userId).has(guildId)) throw notFound('Guilde');
    // L'entretien ne passe qu'une fois par jour : un raid tout juste passé compte déjà.
    copyStartedRaids(tx, now);
    const past = tx
      .select({ raid: raids, run: raidRuns })
      .from(raids)
      .leftJoin(raidRuns, isCurrentRun)
      .where(inPeriod(now))
      .all()
      // Annulé avant son heure, un raid n'a pas de copie.
      .filter(({ raid, run }) => (run ?? raid).guildId === guildId);
    const held = past.flatMap(({ raid, run }) => (raid.status !== 'cancelled' && run ? [run] : []));
    const runs = withPresent(tx, held);
    return {
      weeks: weeksUntil(now).map((start) => {
        const planned = past.filter(({ raid }) => weekOf(raid.startsAt) === start);
        const cancelled = planned.filter(({ raid }) => raid.status === 'cancelled');
        return { start, planned: planned.length, cancelled: cancelled.length };
      }),
      fill: fillOf(runs),
      shortages: {
        tank: runs.filter((run) => lacks('tank', run)).length,
        healer: runs.filter((run) => lacks('healer', run)).length,
      },
      core: coreOf(tx, guildId, runs),
    };
  });
}

/** Nombre de raids pour chaque valeur de `keyOf`, du plus grand au plus petit. */
function countBy<T, Row>(raids: T[], keyOf: (raid: T) => string | number, toRow: (raid: T) => Row) {
  return [...Map.groupBy(raids, keyOf).values()]
    .map((group) => ({ ...toRow(group[0] as T), raids: group.length }))
    .sort((a, b) => b.raids - a.raids);
}

/** Raids que le joueur a quittés, ou refusés, dans les dernières 24 heures. */
function countLateWithdrawals(tx: DbOrTx, userId: number, now: Date): number {
  const answers = tx
    .select({ answer: signupLog, startsAt: raids.startsAt })
    .from(signupLog)
    .innerJoin(raids, eq(raids.id, signupLog.raidId))
    .where(and(inPeriod(now), ne(raids.status, 'cancelled'), eq(signupLog.userId, userId)))
    .orderBy(asc(signupLog.id))
    .all();
  return [...Map.groupBy(answers, ({ answer }) => answer.raidId).values()].filter((changes) => {
    // Les inscriptions ferment à l'heure du raid : la dernière réponse est celle qu'il avait alors.
    const last = changes.at(-1)?.answer.attendance ?? 'absent';
    const wasPresent = changes.some(({ answer, startsAt }, index) => {
      // Une réponse vaut jusqu'à la suivante.
      const until = changes[index + 1]?.answer.at ?? startsAt;
      return answer.attendance === 'present' && startsAt.getTime() - until.getTime() < DAY_MS;
    });
    return last === 'absent' && wasPresent;
  }).length;
}

/** Raids où le joueur était inscrit présent. À ne donner qu'à lui. */
export function getPlayerActivity(db: Db, userId: number, now: Date): PlayerActivity {
  return db.transaction((tx) => {
    copyStartedRaids(tx, now);
    const mine = tx
      .select({ run: raidRuns, player: raidRunPlayers, character: characters })
      .from(raids)
      .innerJoin(raidRuns, isCurrentRun)
      .innerJoin(raidRunPlayers, eq(raidRunPlayers.runId, raidRuns.id))
      .leftJoin(characters, eq(characters.id, raidRunPlayers.characterId))
      .where(
        and(
          inPeriod(now),
          ne(raids.status, 'cancelled'),
          eq(raidRunPlayers.userId, userId),
          eq(raidRunPlayers.attendance, 'present'),
        ),
      )
      .orderBy(asc(raids.startsAt))
      .all()
      .map((raid) => {
        const { classId, role } = SPECS[raid.player.spec];
        return { ...raid, classId, role };
      });
    const published = mine.filter(({ run }) => run.rosterPublished);
    const placedIn = (place: 'group' | 'bench') =>
      published.filter(({ player }) => player.placement === place).length;
    return {
      raids: mine.length,
      byInstance: countBy(
        mine,
        ({ run }) => run.instance,
        ({ run }) => ({ instance: run.instance }),
      ),
      byCharacter: countBy(
        mine,
        ({ character, classId }) => character?.id ?? `classe ${classId}`,
        ({ character, classId }) => ({
          character: character && {
            id: character.id,
            fullName: toCharacterDto(character, null).fullName,
          },
          classId,
        }),
      ),
      byRole: countBy(
        mine,
        ({ role }) => role,
        ({ role }) => ({ role }),
      ),
      placed: { raids: published.length, group: placedIn('group'), bench: placedIn('bench') },
      lateWithdrawals: countLateWithdrawals(tx, userId, now),
    };
  });
}
