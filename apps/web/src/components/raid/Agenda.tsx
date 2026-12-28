import { instanceName, parisTime } from '@frp/shared';
import { Link } from 'react-router';
import {
  type AgendaDay,
  type AgendaPeriod,
  type AgendaRaid,
  formatDay,
  formatPeriod,
} from '../../lib/agenda.ts';
import { Badge } from '../ui.tsx';
import { AttendanceBadge } from './AttendanceBadge.tsx';
import { RaidBadges } from './RaidBadges.tsx';

/** Une ligne par semaine et une colonne par jour ; sur petit écran, une liste des jours avec raid. */
export function Agenda({ periods }: { periods: AgendaPeriod[] }) {
  return (
    <div className="space-y-6">
      {periods.map((period) => (
        <Period key={period.from} period={period} />
      ))}
    </div>
  );
}

function Period({ period }: { period: AgendaPeriod }) {
  const isEmpty = period.days.length === 0;
  return (
    <section className={isEmpty ? 'flex flex-wrap items-baseline gap-x-3' : ''}>
      <h2 className={`flex flex-wrap items-baseline gap-x-3 ${isEmpty ? '' : 'mb-2'}`}>
        {period.name && <span className="text-lg font-semibold">{period.name}</span>}
        <span className={period.name ? 'text-sm text-muted' : 'font-semibold'}>
          {formatPeriod(period)}
        </span>
      </h2>
      {isEmpty ? (
        <p className="text-sm text-muted">Aucun raid</p>
      ) : (
        <ol className="divide-line rounded-lg border border-line lg:grid lg:grid-cols-7 lg:divide-x">
          {period.days.map((day) => (
            <Day key={day.date} day={day} />
          ))}
        </ol>
      )}
    </section>
  );
}

function Day({ day }: { day: AgendaDay }) {
  return (
    <li
      aria-current={day.isToday ? 'date' : undefined}
      className={`min-w-0 gap-3 p-2 max-lg:flex lg:min-h-28 ${day.isToday ? 'bg-accent/5' : ''} ${
        day.raids.length === 0 ? 'max-lg:hidden' : ''
      }`}
    >
      <h3
        className={`text-sm font-medium max-lg:w-16 max-lg:shrink-0 max-lg:pt-2 lg:mb-2 ${
          day.isToday ? 'text-accent' : 'text-muted'
        }`}
      >
        {formatDay(day.date)}
        {day.isToday && <span className="sr-only"> (aujourd'hui)</span>}
      </h3>
      {day.raids.length > 0 && (
        <ul className="min-w-0 flex-1 space-y-2">
          {day.raids.map((raid) => (
            <AgendaCard key={raid.id} raid={raid} />
          ))}
        </ul>
      )}
    </li>
  );
}

function AgendaCard({ raid }: { raid: AgendaRaid }) {
  const { tank, healer, dps } = raid.presentByRole;
  const isCancelled = raid.status === 'cancelled';
  const awaitsAnswer = raid.signupsOpen && !raid.myAttendance;
  return (
    <li
      className={`relative space-y-1 rounded-md border bg-surface p-2 text-sm hover:border-muted ${
        awaitsAnswer ? 'border-accent/60' : 'border-line'
      } ${raid.isPast || isCancelled ? 'opacity-60' : ''}`}
    >
      <p className="flex flex-wrap justify-between gap-x-2 text-muted">
        <span>{parisTime(raid.startsAt)}</span>
        <span>
          {tank + healer + dps}/{raid.raidSize}
          <span className="sr-only"> présents</span>
        </span>
      </p>
      {/* Le lien s'étend à toute la carte. */}
      <Link
        to={`/raids/${raid.id}`}
        className={`block font-semibold wrap-break-word hyphens-auto after:absolute after:inset-0 ${
          isCancelled ? 'line-through' : ''
        }`}
      >
        {raid.title}
      </Link>
      <p className="text-xs text-muted">{instanceName(raid.instance)}</p>
      <p className="flex flex-wrap gap-1">
        {raid.myAttendance ? (
          <AttendanceBadge attendance={raid.myAttendance} />
        ) : (
          <Badge tone={awaitsAnswer ? 'accent' : 'neutral'}>
            {awaitsAnswer ? 'À répondre' : 'Pas inscrit'}
          </Badge>
        )}
        <RaidBadges raid={raid} />
      </p>
    </li>
  );
}
