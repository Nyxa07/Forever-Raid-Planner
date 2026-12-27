import type { RaidDetail, Roster, Signup } from '@frp/shared';
import { countByRole, membersOf, placeOf } from '../../lib/roster.ts';
import { Card } from '../ui.tsx';
import { RoleCounts } from './RoleCounts.tsx';
import { SignupLabel } from './SignupLabel.tsx';

function myPlace(roster: Roster, mine: Signup): string {
  const place = placeOf(roster, mine.id);
  if (place === 'bench') return 'Tu es remplaçant.';
  if (place === 'unplaced') return "Tu n'es pas encore placé dans un groupe.";
  return `Ta place : ${roster.groups[place]?.name}.`;
}

export function PublishedGroups({ raid, mine }: { raid: RaidDetail; mine: Signup | null }) {
  const { roster, rosterPublished, signups } = raid;
  if (!roster || !rosterPublished) {
    return (
      <section>
        <h2 className="mb-2 text-lg font-semibold">Groupes</h2>
        <p className="text-sm text-muted">Les groupes ne sont pas encore publiés.</p>
      </section>
    );
  }
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">Groupes</h2>
      {mine && mine.attendance !== 'absent' && (
        <p className="rounded-md border border-accent/50 bg-accent/10 p-3 font-medium wrap-anywhere">
          {myPlace(roster, mine)}
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {roster.groups.map((group, index) => (
          <GroupCard
            // biome-ignore lint/suspicious/noArrayIndexKey: un groupe n'a pas d'autre identité
            key={index}
            title={group.name}
            members={membersOf(signups, group.signupIds)}
            mine={mine}
          />
        ))}
        {roster.bench.length > 0 && (
          <GroupCard title="Remplaçants" members={membersOf(signups, roster.bench)} mine={mine} />
        )}
      </div>
    </section>
  );
}

function GroupCard({
  title,
  members,
  mine,
}: {
  title: string;
  members: Signup[];
  mine: Signup | null;
}) {
  return (
    <Card className="space-y-3">
      <div>
        <h3 className="font-semibold wrap-anywhere">{title}</h3>
        <p className="text-xs text-muted">
          {members.length} {members.length > 1 ? 'joueurs' : 'joueur'} ·{' '}
          <RoleCounts counts={countByRole(members)} />
        </p>
      </div>
      <ul className="space-y-2">
        {members.map((signup) => (
          <li
            key={signup.id}
            className={signup.id === mine?.id ? 'border-l-4 border-accent pl-2' : undefined}
          >
            {signup.id === mine?.id && <p className="text-xs font-semibold text-accent">Toi</p>}
            <SignupLabel signup={signup} showRole />
          </li>
        ))}
      </ul>
    </Card>
  );
}
