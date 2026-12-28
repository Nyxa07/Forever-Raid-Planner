import type { Roster } from '@frp/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useBlocker } from 'react-router';
import { RequestError } from './api.ts';
import { cacheRaid, raidApi, raidQuery } from './raids.ts';
import { createSaveQueue, type SaveState } from './saveQueue.ts';

/**
 * Le brouillon ne pourra plus être enregistré : la répartition a changé, ou l'on ne gère plus le raid.
 * `invalid_roster` : un joueur s'est retiré sans avoir été placé, ce qui ne change pas la version.
 */
const isLost = (error: unknown) =>
  error instanceof RequestError &&
  ['stale_roster', 'invalid_roster', 'forbidden', 'guild_only'].includes(error.code);

/** Enregistre la répartition au fil des changements. */
export function useRosterSaver(raidId: string) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<SaveState<Roster>>({ status: 'saved' });
  const [editing, setEditing] = useState(false);
  const [queue] = useState(() =>
    createSaveQueue<Roster>({
      send: async (roster, version) => {
        try {
          const raid = await raidApi.saveRoster(raidId, { ...roster, version });
          await cacheRaid(queryClient, raid);
          return raid.roster?.version ?? version;
        } catch (error) {
          // Recharger avant d'annoncer le conflit : l'écran passe droit à la répartition à jour.
          if (isLost(error)) {
            await queryClient.invalidateQueries({ queryKey: raidQuery(raidId).queryKey });
          }
          throw error;
        }
      },
      isConflict: isLost,
      onChange: setState,
    }),
  );

  const draft = 'draft' in state ? state.draft : null;
  const hasUnsavedChanges = draft !== null || editing;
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
    if (editing) {
      // Quitter le champ enregistre le nom de groupe en cours de saisie.
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      setEditing(false);
    } else if (state.status === 'saved') blocker.proceed();
    else if (state.status === 'conflict') blocker.reset();
  }, [blocker, state.status, editing]);

  function save(roster: Roster, version: number) {
    // Continuer à composer après un échec, c'est renoncer à quitter la page.
    if (blocker.state === 'blocked' && state.status === 'failed') blocker.reset();
    queue.push(roster, version);
  }

  /** Quitter en abandonnant les changements ; null si l'on n'a pas demandé à quitter. */
  const leave = blocker.state === 'blocked' ? () => blocker.proceed() : null;

  return { state, draft, save, retry: queue.retry, leave, setEditing };
}
