import {
  ACTIVITY_WEEKS,
  type GuildActivity as Activity,
  CORE_WEEKS,
  type Guild,
  instanceName,
  parisDay,
} from '@frp/shared';
import { useQuery } from '@tanstack/react-query';
import { guildActivityQuery, percentLabel, raidsLabel, weekRows } from '../../lib/activity.ts';
import { formatDate } from '../../lib/agenda.ts';
import { ActivityCard } from '../activity/ActivityCard.tsx';
import { BarList, Legend } from '../activity/BarList.tsx';
import { RoleLabel } from '../raid/RoleIcon.tsx';
import { LoadState, Notice } from '../ui.tsx';

export function GuildActivity({ guild }: { guild: Guild }) {
  const query = useQuery(guildActivityQuery(guild.id));
  if (!query.data) return <LoadState query={query} />;
  const { weeks, raids, raidWeeks, fill, shortages, core } = query.data;
  const today = parisDay(new Date(query.dataUpdatedAt).toISOString());
  if (weeks.every((week) => week.planned === 0)) {
    return (
      <Notice>
        Aucun raid réservé à la guilde n'était prévu ces {ACTIVITY_WEEKS} dernières semaines. Son
        activité s'affichera ici après le prochain.
      </Notice>
    );
  }
  return (
    <>
      <p className="mb-4 text-sm text-muted">
        Raids réservés à la guilde des {ACTIVITY_WEEKS} dernières semaines, une fois leur heure
        passée.
      </p>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Weeks weeks={weeks} />
        {raids === 0 ? (
          <Notice>
            Tous les raids de cette période ont été annulés : il n'y a rien d'autre à montrer.
          </Notice>
        ) : (
          <div className="space-y-4">
            <Fill fill={fill} />
            <Shortages shortages={shortages} raids={raids} />
            <Core core={core} raidWeeks={raidWeeks} today={today} />
          </div>
        )}
      </div>
    </>
  );
}

function Weeks({ weeks }: Pick<Activity, 'weeks'>) {
  return (
    <ActivityCard title="Raids par semaine" about="Du mercredi au mardi.">
      {weeks.some((week) => week.cancelled > 0) && <Legend labels={['Non annulés', 'Annulés']} />}
      <BarList bars={weekRows(weeks)} />
    </ActivityCard>
  );
}

function Fill({ fill }: Pick<Activity, 'fill'>) {
  return (
    <ActivityCard
      title="Remplissage moyen"
      about="Inscrits présents à l'heure du raid, par rapport à sa taille."
    >
      <BarList
        hasLimit
        bars={fill.map(({ instance, raids, average }) => ({
          id: instance,
          label: (
            <>
              {instanceName(instance)} <span className="text-muted">({raidsLabel(raids)})</span>
            </>
          ),
          value: percentLabel(average),
          shares: [average],
        }))}
      />
    </ActivityCard>
  );
}

function Shortages({ shortages, raids }: Pick<Activity, 'shortages' | 'raids'>) {
  const roles = [
    { id: 'tank', label: 'Tanks', short: shortages.tank },
    { id: 'healer', label: 'Soigneurs', short: shortages.healer },
  ] as const;
  return (
    <ActivityCard
      title="Tanks et soigneurs"
      about="Raids où il en manquait : moins d'inscrits présents que le minimum conseillé pour la taille du raid."
    >
      <BarList
        hasLimit
        bars={roles.map(({ id, label, short }) => ({
          id,
          label: <RoleLabel role={id} label={label} />,
          value: short === 0 ? 'Aucun raid' : `${raidsLabel(short)} sur ${raids}`,
          shares: [short / raids],
        }))}
      />
    </ActivityCard>
  );
}

function Core({
  core,
  raidWeeks,
  today,
}: Pick<Activity, 'core' | 'raidWeeks'> & { today: string }) {
  const { counted, needed } = CORE_WEEKS;
  // Assez de semaines, mais pas de noyau : la guilde est à l'arrêt, elle ne débute pas.
  if (!core && raidWeeks >= counted) return null;
  const since = core ? `, depuis le ${formatDate(core.since, today)}` : '';
  return (
    <ActivityCard
      title="Noyau régulier"
      about={`Membres inscrits présents au moins ${needed} des ${counted} dernières semaines de raids${since}.`}
    >
      {core === null && (
        <p className="text-muted">
          Il faut {counted} semaines avec un raid non annulé, il y en a {raidWeeks} pour l'instant.
        </p>
      )}
      {core?.members.length === 0 && <p className="text-muted">Aucun membre pour l'instant.</p>}
      <ul className="flex flex-wrap gap-2">
        {core?.members.map(({ userId, name }) => (
          <li key={userId} className="rounded border border-line bg-raised px-2 py-1 wrap-anywhere">
            {name}
          </li>
        ))}
      </ul>
    </ActivityCard>
  );
}
