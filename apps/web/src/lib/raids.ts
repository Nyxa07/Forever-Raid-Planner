import type { Equipment, RaidDetail, RaidSummary } from '@frp/shared';
import { type QueryClient, queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './api.ts';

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

export const equipmentQuery = (raidId: string, signupId: number) =>
  queryOptions({
    queryKey: ['equipment', raidId, signupId],
    queryFn: () => api<Equipment>(`/raids/${raidId}/signups/${signupId}/equipment`),
    staleTime: 15 * 60_000,
  });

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
  return useMutation({ mutationFn, onSuccess: (raid) => cacheRaid(queryClient, raid) });
}
