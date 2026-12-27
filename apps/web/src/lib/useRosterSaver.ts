import type { RaidDetail, Roster } from '@frp/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { api, RequestError } from './api.ts';
import { cacheRaid, raidQuery } from './raids.ts';
import { createSaveQueue, type SaveState } from './saveQueue.ts';

/** `invalid_roster` : un joueur s'est retiré sans avoir été placé, ce qui ne change pas la version. */
const isOutdated = (error: unknown) =>
  error instanceof RequestError && ['stale_roster', 'invalid_roster'].includes(error.code);

/** Enregistre la répartition au fil des changements. */
export function useRosterSaver(raidId: string) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<SaveState<Roster>>({ status: 'saved' });
  const [queue] = useState(() =>
    createSaveQueue<Roster>({
      send: async (roster, version) => {
        try {
          const body = { ...roster, version };
          const raid = await api<RaidDetail>(`/raids/${raidId}/roster`, 'PUT', body);
          await cacheRaid(queryClient, raid);
          return raid.roster?.version ?? version;
        } catch (error) {
          // Recharger avant d'annoncer le conflit : l'écran passe droit à la répartition à jour.
          if (isOutdated(error)) {
            await queryClient.invalidateQueries({ queryKey: raidQuery(raidId).queryKey });
          }
          throw error;
        }
      },
      isConflict: isOutdated,
      onChange: setState,
    }),
  );

  const draft = 'draft' in state ? state.draft : null;
  const hasUnsavedChanges = draft !== null;
  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [hasUnsavedChanges]);

  return { state, draft, save: queue.push, retry: queue.retry };
}
