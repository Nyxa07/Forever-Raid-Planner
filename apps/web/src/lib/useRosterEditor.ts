import type { Roster, RosterProposal } from '@frp/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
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

/**
 * Composition des groupes d'un raid. Chaque changement est enregistré aussitôt, sauf ceux apportés à
 * une proposition : elle s'affiche à la place des groupes jusqu'à ce qu'on la garde ou l'abandonne.
 */
export function useRosterEditor(raidId: string, saved: Roster & { version: number }) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<SaveState<Roster>>({ status: 'saved' });
  const [editing, setEditing] = useState(false);
  const [proposal, setProposal] = useState<RosterProposal | null>(null);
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
  const roster: Roster = proposal ?? draft ?? saved;
  const hasUnsavedChanges = draft !== null || editing || proposal !== null;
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
      return;
    }
    // La garder ou l'abandonner laissera partir.
    if (proposal) return;
    if (state.status === 'saved') blocker.proceed();
    else if (state.status === 'conflict') blocker.reset();
  }, [blocker, state.status, editing, proposal]);

  const request = useMutation({
    mutationFn: async () => {
      const proposed = await raidApi.proposeRoster(raidId);
      // Un joueur inscrit depuis le chargement de la page y aurait une place, mais resterait invisible.
      await queryClient.fetchQuery({ ...raidQuery(raidId), staleTime: 0 });
      return proposed;
    },
  });
  // Cliquer sur « Proposer » en quittant le nom d'un groupe lance d'abord son enregistrement : la
  // demande attend alors qu'il réussisse, et s'annule sinon.
  const [requested, setRequested] = useState(false);
  const { mutate } = request;
  useEffect(() => {
    if (!requested || state.status === 'saving') return;
    setRequested(false);
    if (state.status === 'saved') mutate(undefined, { onSuccess: setProposal });
  }, [requested, state.status, mutate]);

  function propose() {
    // Un conflit déjà annoncé ne doit ni bloquer la demande, ni retenir ensuite sur la page.
    if (state.status === 'conflict') setState({ status: 'saved' });
    setRequested(true);
  }

  function save(next: Roster, version: number) {
    // Continuer à composer après un échec, c'est renoncer à quitter la page.
    if (blocker.state === 'blocked' && state.status === 'failed') blocker.reset();
    queue.push(next, version);
  }

  function change(next: Roster) {
    if (next === roster) return;
    if (proposal) {
      // De même en retouchant une proposition ; un nom enregistré par le départ lui-même n'en est pas.
      if (blocker.state === 'blocked' && !editing) blocker.reset();
      setProposal({ ...proposal, ...next });
      return;
    }
    // La réponse attendue ignorerait ce changement : `reset` la fait oublier.
    setRequested(false);
    request.reset();
    save(next, saved.version);
  }

  function keep() {
    if (!proposal) return;
    const { groups, bench, version } = proposal;
    setProposal(null);
    save({ groups, bench }, version);
  }

  return {
    /** Groupes à afficher. */
    roster,
    state,
    retry: queue.retry,
    /** Quitter en abandonnant les changements ; null si l'on n'a pas demandé à quitter. */
    leave: blocker.state === 'blocked' ? () => blocker.proceed() : null,
    change,
    setEditing,
    proposal,
    propose,
    isProposing: requested || request.isPending,
    proposalError: request.error,
    keep,
    discard: () => setProposal(null),
  };
}
