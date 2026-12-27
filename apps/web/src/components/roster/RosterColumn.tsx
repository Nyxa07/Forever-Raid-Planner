import { useDroppable } from '@dnd-kit/core';
import type { Signup } from '@frp/shared';
import type { ReactNode } from 'react';
import { countByRole, type Place } from '../../lib/roster.ts';
import { RoleCounts } from '../raid/RoleCounts.tsx';
import { PlayerCard } from './PlayerCard.tsx';

export function RosterColumn({
  place,
  title,
  members,
  empty,
  summary,
  actions,
  onPlace,
}: {
  place: Place;
  title: ReactNode;
  members: Signup[];
  empty: string;
  /** Remplace le simple nombre de joueurs. */
  summary?: ReactNode;
  actions?: ReactNode;
  onPlace: (signup: Signup, next: Element | null) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: String(place), data: { place } });
  return (
    <section
      ref={setNodeRef}
      className={`min-w-0 space-y-3 rounded-lg border bg-surface p-3 ${isOver ? 'border-accent' : 'border-line'}`}
    >
      <div className="space-y-1">
        {title}
        <p className="text-sm">
          {summary ?? `${members.length} ${members.length > 1 ? 'joueurs' : 'joueur'}`}
        </p>
        <p className="text-xs text-muted">
          <RoleCounts counts={countByRole(members)} />
        </p>
      </div>
      {members.length === 0 && <p className="text-sm text-muted">{empty}</p>}
      <ul className="space-y-2">
        {members.map((signup) => (
          <PlayerCard key={signup.id} signup={signup} onPlace={onPlace} />
        ))}
      </ul>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </section>
  );
}
