import type {
  Equipment,
  RaidDetail,
  RaidInput,
  RaidPatch,
  RaidSummary,
  RosterInput,
  Signup,
  SignupInput,
} from '@frp/shared';
import { type QueryClient, queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, RequestError } from './api.ts';

export const raidsQuery = queryOptions({
  queryKey: ['raids'],
  queryFn: () => api<RaidSummary[]>('/raids'),
});

export const raidQuery = (id: string) =>
  queryOptions({
    queryKey: ['raid', id],
    queryFn: () => api<RaidDetail>(`/raids/${id}`),
    // Une fiche reçue d'une mutation ne se recharge pas en changeant de page, mais toujours en
    // revenant sur l'onglet.
    staleTime: 30_000,
    refetchOnWindowFocus: 'always',
  });

export const equipmentQuery = (raidId: string, signup: Signup) =>
  queryOptions({
    // Le personnage fait partie de la clé : un joueur peut en changer sans changer d'inscription.
    queryKey: ['equipment', raidId, signup.id, signup.character?.id],
    queryFn: () => api<Equipment>(`/raids/${raidId}/signups/${signup.id}/equipment`),
    staleTime: 15 * 60_000,
  });

/** Le raid est réservé à une guilde dont l'utilisateur ne fait pas partie. */
export const isGuildOnly = (error: unknown): error is RequestError =>
  error instanceof RequestError && error.code === 'guild_only';

const write = (path: string, method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', body?: object) =>
  api<RaidDetail>(`/raids${path}`, method, body);

/** Écritures sur un raid ; chacune renvoie la fiche à jour. */
export const raidApi = {
  create: (input: RaidInput) => write('', 'POST', input),
  update: (id: string, patch: RaidPatch) => write(`/${id}`, 'PATCH', patch),
  signUp: (id: string, input: SignupInput) => write(`/${id}/signup`, 'PUT', input),
  withdraw: (id: string) => write(`/${id}/signup`, 'DELETE'),
  saveRoster: (id: string, roster: RosterInput) => write(`/${id}/roster`, 'PUT', roster),
  publish: (id: string, published: boolean) => write(`/${id}/publication`, 'PUT', { published }),
  addManager: (id: string, userId: number) => write(`/${id}/managers/${userId}`, 'PUT'),
  removeManager: (id: string, userId: number) => write(`/${id}/managers/${userId}`, 'DELETE'),
};

/** Remplace la fiche en cache par celle que renvoie une mutation. */
export async function cacheRaid(queryClient: QueryClient, raid: RaidDetail) {
  const { queryKey } = raidQuery(raid.id);
  // Un rechargement parti avant la mutation rapporterait l'ancien état.
  await queryClient.cancelQueries({ queryKey });
  queryClient.setQueryData(queryKey, raid);
}

export function useRaidMutation<Variables = void>(
  mutationFn: (variables: Variables) => Promise<RaidDetail>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: (raid) => cacheRaid(queryClient, raid),
    onError: (error) => {
      // Accès perdu, par exemple en se retirant d'un raid d'une autre guilde : la page doit le dire.
      if (isGuildOnly(error)) return queryClient.invalidateQueries({ queryKey: ['raid'] });
    },
  });
}
