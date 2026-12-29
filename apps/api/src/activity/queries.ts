import {
  ACTIVITY_WEEKS,
  addDays,
  CORE_WEEKS,
  fromParisInput,
  type GuildActivity,
  type PlayerActivity,
  type Role,
  raidWeekStart,
  SPECS,
} from '@frp/shared';
import { and, eq, inArray } from 'drizzle-orm';
import { displayName } from '../auth/sessions.ts';
import { toCharacterDto } from '../characters/store.ts';
import type { Db, DbOrTx } from '../db/index.ts';
import { characters, users } from '../db/schema.ts';
import { notFound } from '../errors.ts';
import { guildRightsOf } from '../guilds/rights.ts';
import { guildHistory, type HeldRaid, lastRaidWeeks, playerHistory } from '../raids/history.ts';
import { RAID_RULES, rulesFor } from '../raids/rules.ts';

type Player = HeldRaid['players'][number];
type Run = HeldRaid & { present: Player[] };
type RaidWeek = ReturnType<typeof lastRaidWeeks>[number];

const isPresent = ({ attendance }: Player) => attendance === 'present';

/** Début des semaines du bilan, de celle en cours à la plus ancienne. */
function weeksUntil(now: Date): string[] {
  const current = raidWeekStart(now.toISOString());
  return Array.from({ length: ACTIVITY_WEEKS }, (_, index) => addDays(current, -7 * index));
}

const periodStart = (now: Date) => new Date(fromParisInput(`${weeksUntil(now).at(-1)}T00:00`));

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
function coreOf(tx: DbOrTx, guildId: number, weeks: RaidWeek[]): GuildActivity['core'] {
  const oldest = weeks[CORE_WEEKS.counted - 1];
  if (!oldest) return null;
  const weeksOf = new Map<number, number>();
  for (const { held } of weeks) {
    const present = held.flatMap(({ players }) => players.filter(isPresent));
    for (const userId of new Set(present.map((player) => player.userId))) {
      weeksOf.set(userId, (weeksOf.get(userId) ?? 0) + 1);
    }
  }
  const regulars = [...weeksOf]
    .filter(([, count]) => count >= CORE_WEEKS.needed)
    .map(([userId]) => userId);
  const members = tx
    .select({ id: characters.userId })
    .from(characters)
    .where(eq(characters.guildId, guildId));
  return {
    since: oldest.start,
    members: tx
      .select()
      .from(users)
      .where(and(inArray(users.id, regulars), inArray(users.id, members)))
      .all()
      .map((user) => ({ userId: user.id, name: displayName(user) }))
      .sort((a, b) => a.name.localeCompare(b.name, 'fr')),
  };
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
    const { held, cancelled } = guildHistory(tx, guildId, periodStart(now), now);
    const runs = held.map((run) => ({ ...run, present: run.players.filter(isPresent) }));
    const byWeek = Map.groupBy(runs, (run) => raidWeekStart(run.startsAt.toISOString()));
    const cancelledByWeek = Map.groupBy(cancelled, (raid) =>
      raidWeekStart(raid.startsAt.toISOString()),
    );
    const coreWeeks = lastRaidWeeks(tx, guildId, CORE_WEEKS.counted, now);
    return {
      weeks: weeksUntil(now).map((start) => {
        const calledOff = cancelledByWeek.get(start)?.length ?? 0;
        const planned = (byWeek.get(start)?.length ?? 0) + calledOff;
        return { start, planned, cancelled: calledOff };
      }),
      raids: runs.length,
      fill: fillOf(runs),
      shortages: {
        tank: runs.filter((run) => lacks('tank', run)).length,
        healer: runs.filter((run) => lacks('healer', run)).length,
      },
      raidWeeks: coreWeeks.length,
      // Une guilde à l'arrêt a encore ses dernières semaines de raids, mais plus de noyau.
      core: runs.length > 0 ? coreOf(tx, guildId, coreWeeks) : null,
    };
  });
}

/** Nombre de raids pour chaque valeur de `keyOf`, du plus grand au plus petit. */
function countBy<T, Row>(raids: T[], keyOf: (raid: T) => string | number, toRow: (raid: T) => Row) {
  return [...Map.groupBy(raids, keyOf).values()]
    .map((group) => ({ ...toRow(group[0] as T), raids: group.length }))
    .sort((a, b) => b.raids - a.raids);
}

/** Raids où le joueur était inscrit présent. À ne donner qu'à lui. */
export function getPlayerActivity(db: Db, userId: number, now: Date): PlayerActivity {
  return db.transaction((tx) => {
    const { signedUp, lateWithdrawals } = playerHistory(tx, userId, periodStart(now), now);
    const present = signedUp.filter(({ player }) => isPresent(player));
    const ids = present.flatMap(({ player }) => player.characterId ?? []);
    const known = new Map<number | null, { id: number; fullName: string }>(
      tx
        .select()
        .from(characters)
        .where(inArray(characters.id, ids))
        .all()
        .map((row) => [row.id, { id: row.id, fullName: toCharacterDto(row, null).fullName }]),
    );
    const mine = present.map(({ run, player }) => {
      const { classId, role } = SPECS[player.spec];
      return { run, player, character: known.get(player.characterId) ?? null, classId, role };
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
        ({ character, classId }) => ({ character, classId }),
      ),
      byRole: countBy(
        mine,
        ({ role }) => role,
        ({ role }) => ({ role }),
      ),
      placed: { raids: published.length, group: placedIn('group'), bench: placedIn('bench') },
      lateWithdrawals: lateWithdrawals.length,
    };
  });
}
