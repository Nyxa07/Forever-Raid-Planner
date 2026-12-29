import type { RaidDetail, RaidPatch } from '@frp/shared';
import { Link } from 'react-router';
import { raidApi, useRaidMutation } from '../../lib/raids.ts';
import { ConfirmButton } from '../ConfirmButton.tsx';
import { CopyButton } from '../CopyButton.tsx';
import { Button, buttonClass, Notice } from '../ui.tsx';
import { AnnounceOnDiscord } from './AnnounceOnDiscord.tsx';

export function ManagerActions({ raid }: { raid: RaidDetail }) {
  const page = `/raids/${raid.id}`;
  const update = useRaidMutation((patch: RaidPatch) => raidApi.update(raid.id, patch));
  const setStatus = (status: RaidDetail['status']) => update.mutate({ status });
  const upcoming = Date.parse(raid.startsAt) > Date.now();

  return (
    <section aria-label="Gestion du raid" className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <CopyButton label="Copier le lien" text={window.location.origin + page} />
        <Link to={`${page}/groupes`} className={buttonClass('secondary')}>
          Répartir les groupes
        </Link>
        <Link to={`${page}/modifier`} className={buttonClass('secondary')}>
          Modifier
        </Link>
        {raid.status === 'open' && upcoming && (
          <Button
            variant="secondary"
            disabled={update.isPending}
            onClick={() => setStatus('closed')}
          >
            Clore les inscriptions
          </Button>
        )}
        {raid.status === 'closed' && upcoming && (
          <Button variant="secondary" disabled={update.isPending} onClick={() => setStatus('open')}>
            Rouvrir les inscriptions
          </Button>
        )}
        {raid.status === 'cancelled' ? (
          <ConfirmButton
            key="restore"
            variant="secondary"
            label="Rétablir le raid"
            question="Rétablir ce raid ? Les inscriptions seront rouvertes."
            confirmLabel="Oui, rétablir"
            disabled={update.isPending}
            onConfirm={() => setStatus('open')}
          />
        ) : (
          <ConfirmButton
            key="cancel"
            label="Annuler le raid"
            question="Annuler ce raid ? Il restera visible, marqué « Annulé », et plus personne ne pourra s'inscrire. Tu pourras le rétablir."
            confirmLabel="Oui, annuler le raid"
            disabled={update.isPending}
            onConfirm={() => setStatus('cancelled')}
          />
        )}
      </div>
      {update.isError && <Notice tone="error">{update.error.message}</Notice>}
      <AnnounceOnDiscord raid={raid} />
    </section>
  );
}
