import { addDays, type GuildActivity, type PlayerActivity } from '@frp/shared';
import { queryOptions } from '@tanstack/react-query';
import { formatPeriod } from './agenda.ts';
import { api } from './api.ts';

export const guildActivityQuery = (guildId: number) =>
  queryOptions({
    queryKey: ['activity', 'guild', guildId],
    queryFn: () => api<GuildActivity>(`/guilds/${guildId}/activity`),
  });

export const playerActivityQuery = queryOptions({
  queryKey: ['activity', 'me'],
  queryFn: () => api<PlayerActivity>('/me/activity'),
});

type Week = GuildActivity['weeks'][number];

const plannedLabel = ({ planned, cancelled }: Week): string => {
  if (planned === 0) return 'Aucun raid';
  const total = planned > 1 ? `${planned} prévus` : '1 prévu';
  if (cancelled === 0) return total;
  if (cancelled < planned) {
    return `${total}, dont ${cancelled} ${cancelled > 1 ? 'annulés' : 'annulé'}`;
  }
  return `${total}, ${planned > 1 ? 'tous annulés' : 'annulé'}`;
};

/** Une ligne par semaine : ses raids, puis la part non annulée et la part annulée de sa barre. */
export function weekRows(weeks: Week[]) {
  const busiest = Math.max(1, ...weeks.map((week) => week.planned));
  return weeks.map((week, index) => ({
    id: week.start,
    // Les raids à venir ne comptent pas encore.
    label:
      index === 0
        ? "Cette semaine, jusqu'ici"
        : formatPeriod({ from: week.start, to: addDays(week.start, 6) }),
    value: plannedLabel(week),
    shares: [(week.planned - week.cancelled) / busiest, week.cancelled / busiest],
  }));
}

/** Une ligne par élément compté, sa barre mesurée au plus fréquent. */
export function countRows<T extends { raids: number }>(counts: T[]) {
  const highest = Math.max(1, ...counts.map(({ raids }) => raids));
  return counts.map((count) => ({
    ...count,
    value: raidsLabel(count.raids),
    shares: [count.raids / highest],
  }));
}

export const raidsLabel = (raids: number) => `${raids} ${raids > 1 ? 'raids' : 'raid'}`;

/** « 92 % » ; plus de 100 % quand il y a plus d'inscrits présents que de places. */
export const percentLabel = (share: number) =>
  share.toLocaleString('fr-FR', { style: 'percent', maximumFractionDigits: 0 });
