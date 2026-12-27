import { formatParis, INSTANCES, type RaidSummary } from '@frp/shared';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { AttendanceBadge } from '../components/raid/AttendanceBadge.tsx';
import { PresentCount } from '../components/raid/PresentCount.tsx';
import { RaidBadges } from '../components/raid/RaidBadges.tsx';
import { buttonClass, LoadState, Notice, PageTitle } from '../components/ui.tsx';
import { raidsQuery } from '../lib/raids.ts';

export function RaidsPage() {
  const query = useQuery(raidsQuery);
  return (
    <>
      <PageTitle
        action={
          <Link to="/raids/nouveau" className={buttonClass()}>
            Créer un raid
          </Link>
        }
      >
        Mes raids
      </PageTitle>
      {query.data ? <RaidLists raids={query.data} /> : <LoadState query={query} />}
    </>
  );
}

function RaidLists({ raids }: { raids: RaidSummary[] }) {
  if (raids.length === 0) {
    return (
      <Notice>
        Aucun raid pour l'instant. Crée le tien et partage son lien, ou ouvre le lien qu'un
        organisateur t'a envoyé : le raid apparaîtra ici dès ton inscription.
      </Notice>
    );
  }
  const now = Date.now();
  const upcoming = raids.filter((raid) => Date.parse(raid.startsAt) > now);
  const past = raids.filter((raid) => Date.parse(raid.startsAt) <= now);
  return (
    <div className="space-y-8">
      <RaidList title="À venir" raids={upcoming} empty="Aucun raid à venir." />
      {past.length > 0 && <RaidList title="Passés" raids={past} />}
    </div>
  );
}

function RaidList({
  title,
  raids,
  empty,
}: {
  title: string;
  raids: RaidSummary[];
  empty?: string;
}) {
  return (
    <section>
      <h2 className="mb-3 text-lg font-semibold">{title}</h2>
      {raids.length === 0 && <p className="text-sm text-muted">{empty}</p>}
      <ul className="grid gap-3 sm:grid-cols-2">
        {raids.map((raid) => (
          <RaidCard key={raid.id} raid={raid} />
        ))}
      </ul>
    </section>
  );
}

function RaidCard({ raid }: { raid: RaidSummary }) {
  return (
    <li className="relative space-y-2 rounded-lg border border-line bg-surface p-4 text-sm hover:border-muted">
      <div className="flex flex-wrap items-center gap-2">
        {/* Le lien s'étend à toute la carte. */}
        <Link
          to={`/raids/${raid.id}`}
          className="min-w-0 text-base font-semibold wrap-anywhere after:absolute after:inset-0"
        >
          {raid.title}
        </Link>
        <RaidBadges raid={raid} />
      </div>
      <p className="text-muted">
        {INSTANCES[raid.instance].name} · {formatParis(raid.startsAt)}
      </p>
      <p>
        <PresentCount raid={raid} />
      </p>
      <p className="flex items-center gap-2">
        <span className="text-muted">Mon statut :</span>
        {raid.myAttendance ? <AttendanceBadge attendance={raid.myAttendance} /> : 'pas inscrit'}
      </p>
    </li>
  );
}
