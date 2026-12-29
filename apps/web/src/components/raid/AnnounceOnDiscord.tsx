import { formatParis, type RaidDetail } from '@frp/shared';
import { raidApi, useRaidMutation } from '../../lib/raids.ts';
import { ConfirmButton } from '../ConfirmButton.tsx';
import { Notice } from '../ui.tsx';

/** Annonce le raid sur le Discord de sa guilde, puis relance. Rien si elle n'y est pas reliée. */
export function AnnounceOnDiscord({ raid }: { raid: RaidDetail }) {
  const announce = useRaidMutation((postedAt: string | null) =>
    raidApi.announce(raid.id, postedAt),
  );
  if (!raid.discord || !raid.signupsOpen) return null;
  const { postedAt } = raid.discord;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <ConfirmButton
          variant="secondary"
          label={postedAt ? 'Relancer sur Discord' : 'Annoncer sur Discord'}
          question={
            postedAt
              ? "Publier un rappel sur le Discord de la guilde, avec le nombre d'inscrits et le lien ?"
              : "Annoncer ce raid sur le Discord de la guilde, avec sa date et le lien pour s'inscrire ?"
          }
          confirmLabel={postedAt ? 'Oui, relancer' : 'Oui, annoncer'}
          disabled={announce.isPending}
          onConfirm={() => announce.mutate(postedAt)}
        />
        <p role="status" className="text-sm text-muted">
          {announce.isPending ? 'Envoi…' : postedAt && `Dernier message : ${formatParis(postedAt)}`}
        </p>
      </div>
      {announce.isError && <Notice tone="error">{announce.error.message}</Notice>}
    </div>
  );
}
