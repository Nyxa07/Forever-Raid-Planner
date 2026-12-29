import { addDays, parisDay, type RaidSummary, raidWeekStart, withFirst } from '@frp/shared';

export interface AgendaRaid extends RaidSummary {
  isPast: boolean;
}

export interface AgendaDay {
  date: string;
  isToday: boolean;
  raids: AgendaRaid[];
}

/** Une semaine et ses sept jours, ou plusieurs semaines d'affilée sans raid : `days` est alors vide. */
export interface AgendaPeriod {
  from: string;
  to: string;
  /** « Cette semaine », « Semaine prochaine », ou null au-delà. */
  name: string | null;
  days: AgendaDay[];
}

/**
 * Range les raids par semaine, de celle en cours à celle du dernier raid. Les raids des semaines
 * passées sont rendus à part, dans leur ordre d'origine.
 */
export function agendaOf(raids: RaidSummary[], now: number) {
  const nowIso = new Date(now).toISOString();
  const today = parisDay(nowIso);
  const start = raidWeekStart(nowIso);
  const older = raids.filter((raid) => parisDay(raid.startsAt) < start);
  const listed = raids
    .filter((raid) => parisDay(raid.startsAt) >= start)
    .map((raid) => ({ ...raid, isPast: Date.parse(raid.startsAt) <= now }))
    .toSorted((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  const names = new Map([
    [start, 'Cette semaine'],
    [addDays(start, 7), 'Semaine prochaine'],
  ]);
  const period = (from: string, to: string, days: AgendaDay[]): AgendaPeriod => ({
    from,
    to,
    name: (to === addDays(from, 6) && names.get(from)) || null,
    days,
  });

  const periods: AgendaPeriod[] = [];
  /** Début de la première semaine pas encore rangée. */
  let next = start;
  for (const from of new Set(listed.map((raid) => raidWeekStart(raid.startsAt)))) {
    if (from > next) periods.push(period(next, addDays(from, -1), []));
    const days = Array.from({ length: 7 }, (_, index) => {
      const date = addDays(from, index);
      const ofDay = listed.filter((raid) => parisDay(raid.startsAt) === date);
      return { date, isToday: date === today, raids: ofDay };
    });
    periods.push(period(from, addDays(from, 6), days));
    next = addDays(from, 7);
  }
  if (periods.length === 0) periods.push(period(start, addDays(start, 6), []));
  return { periods, older };
}

// Un jour n'a pas de fuseau : il est lu et écrit en UTC.
const dayAndMonth = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'UTC',
  day: 'numeric',
  month: 'short',
});
const weekday = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'UTC',
  weekday: 'short',
  day: 'numeric',
});

/** « 27 janv. – 2 févr. » ; l'année ne s'écrit que si elle change en cours de route. */
export const formatPeriod = ({ from, to }: Pick<AgendaPeriod, 'from' | 'to'>) =>
  withFirst(dayAndMonth.formatRange(new Date(from), new Date(to)));

/** « mer. 13 » */
export const formatDay = (day: string) => withFirst(weekday.format(new Date(day)));

/** « 14 octobre », ou « 14 octobre 2025 » si ce n'est pas la même année que `today`. */
export const formatDate = (day: string, today: string) =>
  withFirst(
    new Date(day).toLocaleDateString('fr-FR', {
      timeZone: 'UTC',
      day: 'numeric',
      month: 'long',
      year: day.slice(0, 4) === today.slice(0, 4) ? undefined : 'numeric',
    }),
  );
