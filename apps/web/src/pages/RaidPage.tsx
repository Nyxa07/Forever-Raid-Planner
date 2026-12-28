import { formatParis, instanceName, type RaidDetail } from '@frp/shared';
import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router';
import { GuildOnly } from '../components/raid/GuildOnly.tsx';
import { ManagerActions } from '../components/raid/ManagerActions.tsx';
import { Managers } from '../components/raid/Managers.tsx';
import { MySignup } from '../components/raid/MySignup.tsx';
import { PresentCount } from '../components/raid/PresentCount.tsx';
import { RaidBadges } from '../components/raid/RaidBadges.tsx';
import { RaidGroups } from '../components/raid/RaidGroups.tsx';
import { SignupList } from '../components/raid/SignupList.tsx';
import { LoadState } from '../components/ui.tsx';
import { isGuildOnly, raidQuery } from '../lib/raids.ts';
import { sessionQuery } from '../lib/session.ts';

export function RaidPage() {
  const { id = '' } = useParams();
  const query = useQuery(raidQuery(id));
  const myUserId = useQuery(sessionQuery).data?.me?.id;
  const raid = query.data;
  if (isGuildOnly(query.error)) return <GuildOnly raidId={id} message={query.error.message} />;
  if (!raid) return <LoadState query={query} />;

  const mine = raid.signups.find((signup) => signup.userId === myUserId) ?? null;
  return (
    <div className="space-y-6">
      <RaidHeader raid={raid} />
      {raid.isManager && <ManagerActions raid={raid} />}
      <MySignup raid={raid} mine={mine} />
      <RaidGroups raid={raid} mine={mine} />
      <SignupList raid={raid} />
      {(raid.isManager || raid.canTakeOver) && <Managers raid={raid} myUserId={myUserId} />}
    </div>
  );
}

function visibility({ guildId, guildName }: RaidDetail): string {
  if (guildId === null) return 'Ouvert à toute personne ayant le lien';
  return guildName ? `Réservé à la guilde « ${guildName} »` : 'Réservé à une guilde';
}

function RaidHeader({ raid }: { raid: RaidDetail }) {
  return (
    <header className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="min-w-0 text-2xl font-semibold wrap-anywhere">{raid.title}</h1>
        <RaidBadges raid={raid} />
      </div>
      <p>
        {instanceName(raid.instance)} · {formatParis(raid.startsAt)} (heure de Paris)
      </p>
      <p className="text-sm text-muted">
        <PresentCount raid={raid} /> · Organisé par{' '}
        {raid.managers.map((manager) => manager.name).join(', ')}
      </p>
      <p className="text-sm text-muted">{visibility(raid)}</p>
      {raid.description && (
        <p className="max-w-prose whitespace-pre-line wrap-anywhere">{raid.description}</p>
      )}
    </header>
  );
}
