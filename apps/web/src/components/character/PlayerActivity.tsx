import {
  ACTIVITY_WEEKS,
  type PlayerActivity as Activity,
  CLASSES,
  instanceName,
} from '@frp/shared';
import { useQuery } from '@tanstack/react-query';
import { countRows, playerActivityQuery, raidsLabel } from '../../lib/activity.ts';
import { ActivityCard } from '../activity/ActivityCard.tsx';
import { BarList } from '../activity/BarList.tsx';
import { RoleLabel } from '../raid/RoleIcon.tsx';
import { Card, ClassName, LoadState, Notice } from '../ui.tsx';

export function PlayerActivity() {
  const query = useQuery(playerActivityQuery);
  if (!query.data) return <LoadState query={query} />;
  const { raids, byInstance, byCharacter, byRole, placed, lateWithdrawals } = query.data;
  const none = (
    <Notice>
      Tu n'as été inscrit présent à aucun raid passé ces {ACTIVITY_WEEKS} dernières semaines. Ton
      activité s'affichera ici après ton prochain raid.
    </Notice>
  );
  if (raids === 0 && lateWithdrawals === 0) return none;
  return (
    <>
      <p className="mb-4 text-sm text-muted">
        Tes raids des {ACTIVITY_WEEKS} dernières semaines, du mercredi au mardi, toutes guildes et
        raids ouverts compris. Toi seul vois cette page.
      </p>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {raids === 0 ? (
          none
        ) : (
          <>
            <Card className="flex items-center gap-3 lg:col-span-2">
              <span className="text-5xl font-semibold">{raids}</span>{' '}
              <span>{raids > 1 ? 'raids' : 'raid'} où tu étais inscrit présent</span>
            </Card>
            <ActivityCard title="Par instance">
              <BarList
                bars={countRows(byInstance).map(({ instance, ...bar }) => ({
                  ...bar,
                  id: instance,
                  label: instanceName(instance),
                }))}
              />
            </ActivityCard>
            <ActivityCard title="Par personnage">
              <BarList
                bars={countRows(byCharacter).map(({ character, classId, ...bar }) => ({
                  ...bar,
                  id: character?.id ?? `classe ${classId}`,
                  label: <CharacterLabel character={character} classId={classId} />,
                }))}
              />
            </ActivityCard>
            <ActivityCard title="Par rôle">
              <BarList
                bars={countRows(byRole).map(({ role, ...bar }) => ({
                  ...bar,
                  id: role,
                  label: <RoleLabel role={role} />,
                }))}
              />
            </ActivityCard>
            <Placed placed={placed} />
          </>
        )}
        <ActivityCard
          title="Désistements"
          about="Raids où tu étais inscrit présent dans les 24 heures d'avant, puis absent ou retiré."
        >
          {lateWithdrawals === 0 ? (
            <p className="text-muted">Aucun sur cette période.</p>
          ) : (
            raidsLabel(lateWithdrawals)
          )}
        </ActivityCard>
      </div>
    </>
  );
}

function CharacterLabel({
  character,
  classId,
}: Pick<Activity['byCharacter'][number], 'character' | 'classId'>) {
  if (character) return <ClassName classId={classId}>{character.fullName}</ClassName>;
  return (
    <>
      <ClassName classId={classId}>{CLASSES[classId]?.name ?? 'Classe inconnue'}</ClassName>{' '}
      <span className="text-muted">(personnage effacé)</span>
    </>
  );
}

/** Seuls comptent les raids dont le joueur pouvait voir les groupes à l'heure dite. */
function Placed({ placed: { raids, group, bench } }: Pick<Activity, 'placed'>) {
  if (raids === 0) {
    return (
      <ActivityCard title="Groupes">
        <p className="text-muted">Aucun de ces raids n'avait ses groupes publiés à son heure.</p>
      </ActivityCard>
    );
  }
  const bar = (id: string, label: string, count: number) => ({
    id,
    label,
    value: count === 0 ? 'Aucun raid' : `${raidsLabel(count)} sur ${raids}`,
    shares: [count / raids],
  });
  return (
    <ActivityCard
      title="Groupes"
      about="Ta place dans les raids dont les groupes étaient publiés à l'heure du raid."
    >
      <BarList
        hasLimit
        bars={[bar('group', 'En groupe', group), bar('bench', 'Remplaçant', bench)]}
      />
    </ActivityCard>
  );
}
