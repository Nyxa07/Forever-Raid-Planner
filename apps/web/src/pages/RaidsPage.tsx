import { formatParis, instanceName, type RaidSummary } from '@frp/shared';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { Agenda } from '../components/raid/Agenda.tsx';
import { AttendanceBadge } from '../components/raid/AttendanceBadge.tsx';
import { PresentCount } from '../components/raid/PresentCount.tsx';
import { RaidBadges } from '../components/raid/RaidBadges.tsx';
import { buttonClass, LoadState, Notice, PageTitle } from '../components/ui.tsx';
import { agendaOf } from '../lib/agenda.ts';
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
        Raids
      </PageTitle>
      {query.data ? (
        // L'heure du chargement : revenir sur l'onglet remet aussi à jour le jour et la semaine.
        <RaidLists raids={query.data} now={query.dataUpdatedAt} />
      ) : (
        <LoadState query={query} />
      )}
    </>
  );
}

function RaidLists({ raids, now }: { raids: RaidSummary[]; now: number }) {
  if (raids.length === 0) {
    return (
      <Notice>
        Aucun raid pour l'instant. Ceux de ta guilde apparaîtront ici. Tu peux aussi créer le tien,
        ou ouvrir le lien qu'un organisateur t'a envoyé.
      </Notice>
    );
  }
  const { periods, older } = agendaOf(raids, now);
  return (
    <div className="space-y-8">
      <Agenda periods={periods} />
      {older.length > 0 && (
        <section>
          <h2 className="mb-3 text-lg font-semibold">Passés</h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {older.map((raid) => (
              <RaidCard key={raid.id} raid={raid} />
            ))}
          </ul>
        </section>
      )}
    </div>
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
        {instanceName(raid.instance)} · {formatParis(raid.startsAt)}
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
