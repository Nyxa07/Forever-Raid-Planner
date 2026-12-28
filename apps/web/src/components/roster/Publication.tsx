import type { RaidDetail } from '@frp/shared';
import { useEffect, useState } from 'react';
import { raidApi, useRaidMutation } from '../../lib/raids.ts';
import type { SaveState } from '../../lib/saveQueue.ts';
import { Button, Card, Notice } from '../ui.tsx';

export function Publication({
  raid,
  saveStatus,
}: {
  raid: RaidDetail;
  saveStatus: SaveState<unknown>['status'];
}) {
  const publish = useRaidMutation((published: boolean) => raidApi.publish(raid.id, published));
  const published = raid.rosterPublished;
  const { mutate } = publish;

  // Cliquer ici en quittant le nom d'un groupe lance d'abord son enregistrement : la publication
  // attend alors qu'il réussisse, et s'annule sinon.
  const [requested, setRequested] = useState<boolean | null>(null);
  useEffect(() => {
    if (requested === null || saveStatus === 'saving') return;
    if (saveStatus === 'saved') mutate(requested);
    setRequested(null);
  }, [requested, saveStatus, mutate]);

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
          disabled={saveStatus === 'failed' || requested !== null || publish.isPending}
          onClick={() => (saveStatus === 'saving' ? setRequested(!published) : mutate(!published))}
        >
          {published ? 'Dépublier' : 'Publier les groupes'}
        </Button>
      </div>
      {publish.isError && <Notice tone="error">{publish.error.message}</Notice>}
    </Card>
  );
}
