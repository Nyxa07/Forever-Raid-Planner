import { formatParis, type RosterProposal } from '@frp/shared';
import { Button, Card } from '../ui.tsx';

/** Dit d'où vient la proposition affichée, et ce que la garder changera. */
export function ProposalNotice({
  proposal: { previousStartsAt },
  published,
}: {
  proposal: RosterProposal;
  published: boolean;
}) {
  return (
    <Card className="space-y-1 text-sm">
      <p className="font-medium">Proposition de répartition</p>
      <p className="text-muted">
        {previousStartsAt &&
          `Ceux qui étaient placés le ${formatParis(previousStartsAt)}, avec le même rôle, retrouvent leur groupe. `}
        {previousStartsAt ? 'Les autres' : 'Les joueurs'} sont répartis selon leur rôle et leur
        classe. Ceux qui étaient déjà dans un groupe n'ont pas bougé, et tu peux encore tout
        modifier.
      </p>
      {published && (
        <p className="text-accent">
          Tes groupes sont publiés : si tu gardes cette proposition, les joueurs la verront
          aussitôt.
        </p>
      )}
    </Card>
  );
}

export function ProposalActions({
  leaving,
  onKeep,
  onDiscard,
}: {
  /** L'utilisateur a voulu quitter la page : elle se fermera dès qu'il aura choisi. */
  leaving: boolean;
  onKeep: () => void;
  onDiscard: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3 text-sm">
      <p role="status" className={`w-full sm:w-auto ${leaving ? 'text-accent' : 'text-muted'}`}>
        {leaving
          ? 'Avant de quitter, garde ou abandonne la proposition.'
          : 'Proposition pas encore enregistrée'}
      </p>
      <Button onClick={onKeep}>Garder ces groupes</Button>
      <Button variant="secondary" onClick={onDiscard}>
        Abandonner
      </Button>
    </div>
  );
}
