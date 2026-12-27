import type { RaidDetail } from '@frp/shared';
import { api } from '../../lib/api.ts';
import { useRaidMutation } from '../../lib/raids.ts';
import { Button, Card, Notice } from '../ui.tsx';

/** `disabled` : des changements ne sont pas encore enregistrés. */
export function Publication({ raid, disabled }: { raid: RaidDetail; disabled: boolean }) {
  const publish = useRaidMutation((published: boolean) =>
    api<RaidDetail>(`/raids/${raid.id}/publication`, 'PUT', { published }),
  );
  const published = raid.rosterPublished;
  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1 basis-60 text-sm">
          <p className="font-medium">{published ? 'Groupes publiés' : 'Groupes non publiés'}</p>
          <p className="text-muted">
            {published
              ? 'Les joueurs voient chaque changement immédiatement.'
              : 'Toi et les autres gestionnaires êtes seuls à les voir. Une fois publiés, chaque changement sera visible immédiatement par les joueurs.'}
          </p>
        </div>
        <Button
          variant={published ? 'secondary' : 'primary'}
          disabled={disabled || publish.isPending}
          onClick={() => publish.mutate(!published)}
        >
          {published ? 'Dépublier' : 'Publier les groupes'}
        </Button>
      </div>
      {publish.isError && <Notice tone="error">{publish.error.message}</Notice>}
    </Card>
  );
}
