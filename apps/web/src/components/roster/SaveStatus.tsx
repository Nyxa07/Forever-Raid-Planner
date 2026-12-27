import type { Roster } from '@frp/shared';
import type { SaveState } from '../../lib/saveQueue.ts';
import { Button } from '../ui.tsx';

export function SaveStatus({ state, onRetry }: { state: SaveState<Roster>; onRetry: () => void }) {
  return (
    <div role="status" className="min-w-0 flex-1 basis-40 text-sm">
      {state.status === 'saved' && <p className="text-muted">Tout est enregistré</p>}
      {state.status === 'saving' && <p className="text-muted">Enregistrement…</p>}
      {state.status === 'failed' && (
        <div className="flex flex-wrap items-center gap-3 text-danger">
          <p>Changements non enregistrés : {state.message}</p>
          <Button variant="secondary" onClick={onRetry}>
            Réessayer
          </Button>
        </div>
      )}
      {state.status === 'conflict' && (
        <p className="text-accent">
          Les groupes ou les inscriptions ont changé entre-temps. Voici la version à jour : ton
          dernier changement n'a pas été enregistré, refais-le si besoin.
        </p>
      )}
    </div>
  );
}
