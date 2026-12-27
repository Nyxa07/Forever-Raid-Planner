import type { RaidDetail, Roster, Signup } from '@frp/shared';
import type { ReactNode } from 'react';
import { membersOf, placeOf } from '../../lib/roster.ts';
import { Badge } from '../ui.tsx';
import { GroupCount, PlacedCount } from './GroupCounts.tsx';
import { SignupLine } from './SignupLabel.tsx';

function myPlace(roster: Roster, mine: Signup): string {
  const place = placeOf(roster, mine.id);
  if (place === 'bench') return 'Tu es remplaçant.';
  if (place === 'unplaced') return "Tu n'es pas encore placé dans un groupe.";
  return `Ta place : ${roster.groups[place]?.name}.`;
}

/** Groupes côte à côte, comme dans l'interface de raid du jeu. */
export function RaidGroups({ raid, mine }: { raid: RaidDetail; mine: Signup | null }) {
  const { roster, rosterPublished, signups, raidSize } = raid;
  const groups = (roster?.groups ?? [])
    .map(({ name, signupIds }) => ({ name, members: membersOf(signups, signupIds) }))
    .filter(({ members }) => members.length > 0);
  const bench = membersOf(signups, roster?.bench ?? []);

  if (!roster || groups.length + bench.length === 0) {
    return (
      <section>
        <h2 className="mb-2 text-lg font-semibold">Groupes</h2>
        <p className="text-sm text-muted">
          {roster ? "Personne n'est encore placé." : 'Les groupes ne sont pas encore publiés.'}
        </p>
      </section>
    );
  }
  return (
    <section className="space-y-3">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-semibold">Groupes</h2>
          {!rosterPublished && <Badge>Non publié : visible des gestionnaires seulement</Badge>}
        </div>
        <PlacedCount members={groups.flatMap(({ members }) => members)} raidSize={raidSize} />
      </div>
      {mine && mine.attendance !== 'absent' && (
        <p className="rounded-md border border-accent/50 bg-accent/10 p-3 font-medium wrap-anywhere">
          {myPlace(roster, mine)}
        </p>
      )}
      <div className="grid grid-cols-2 gap-2 sm:gap-3 md:grid-cols-4">
        {groups.map(({ name, members }, index) => (
          <Group
            // biome-ignore lint/suspicious/noArrayIndexKey: un groupe n'a pas d'autre identité
            key={index}
            name={name}
            count={<GroupCount count={members.length} />}
            members={members}
            mine={mine}
          />
        ))}
        {bench.length > 0 && (
          <Group
            wide
            name="Remplaçants"
            count={<span className="text-xs text-muted">{bench.length}</span>}
            members={bench}
            mine={mine}
          />
        )}
      </div>
    </section>
  );
}

function Group({
  name,
  count,
  members,
  mine,
  wide,
}: {
  name: string;
  count: ReactNode;
  members: Signup[];
  mine: Signup | null;
  /** Occupe toute la largeur, sur autant de colonnes que les groupes. */
  wide?: boolean;
}) {
  return (
    <section
      className={`rounded-lg border border-line bg-surface p-2 ${wide ? 'col-span-full' : ''}`}
    >
      <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-2 px-1">
        <h3 className="min-w-0 text-sm font-semibold wrap-anywhere">{name}</h3>
        {count}
      </div>
      <ul className={wide ? 'grid grid-cols-2 gap-x-3 md:grid-cols-4' : ''}>
        {members.map((signup) => (
          <li
            key={signup.id}
            className={`rounded px-1 py-1 ${signup.id === mine?.id ? 'bg-accent/15 ring-1 ring-accent' : ''}`}
          >
            <SignupLine signup={signup} />
          </li>
        ))}
      </ul>
    </section>
  );
}
