import { useDroppable } from '@dnd-kit/core';
import type { Signup } from '@frp/shared';
import type { ReactNode } from 'react';
import type { Place } from '../../lib/roster.ts';
import { PlayerCard } from './PlayerCard.tsx';

/** Zone où déposer des joueurs : un groupe, les remplaçants ou les joueurs à placer. */
export function RosterColumn({
  place,
  header,
  members,
  empty,
  detailed,
  className = '',
  listClassName = 'space-y-1.5',
  onPlace,
}: {
  place: Place;
  header: ReactNode;
  members: Signup[];
  empty: string;
  /** Affiche aussi joueur, classe, niveau et commentaire. */
  detailed?: boolean;
  className?: string;
  listClassName?: string;
  onPlace: (signup: Signup, next: Element | null) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: String(place), data: { place } });
  return (
    <section
      ref={setNodeRef}
      className={`min-w-0 space-y-2 rounded-lg border bg-surface p-2 ${isOver ? 'border-accent' : 'border-line'} ${className}`}
    >
      {header}
      {members.length === 0 ? (
        <p className="px-1 text-sm text-muted">{empty}</p>
      ) : (
        <ul className={listClassName}>
          {members.map((signup) => (
            <PlayerCard key={signup.id} signup={signup} detailed={detailed} onPlace={onPlace} />
          ))}
        </ul>
      )}
    </section>
  );
}
