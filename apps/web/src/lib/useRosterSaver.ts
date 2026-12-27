import type { Roster } from '@frp/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useBlocker } from 'react-router';
import { RequestError } from './api.ts';
import { cacheRaid, raidApi, raidQuery } from './raids.ts';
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
          const raid = await raidApi.saveRoster(raidId, { ...roster, version });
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

  // Quitter la page pendant un envoi : attendre sa fin, et rester s'il y a quelque chose à dire.
  const blocker = useBlocker(hasUnsavedChanges);
  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    if (state.status === 'saved') blocker.proceed();
    if (state.status === 'conflict') blocker.reset();
  }, [blocker, state.status]);

  /** Quitter en abandonnant les changements ; null si l'on n'a pas demandé à quitter. */
  const leave = blocker.state === 'blocked' ? () => blocker.proceed() : null;

  return { state, draft, save: queue.push, retry: queue.retry, leave };
}
