import type {
  RaidDetail,
  RaidInput,
  RaidPatch,
  RaidSummary,
  RosterInput,
  RosterProposal,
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

/** Le raid est réservé à une guilde dont l'utilisateur ne fait pas partie. */
export const isGuildOnly = (error: unknown): error is RequestError =>
  error instanceof RequestError && error.code === 'guild_only';

const write = <T = RaidDetail>(
  path: string,
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  body?: object,
) => api<T>(`/raids${path}`, method, body);

/** Présents à un raid, tous rôles confondus. */
export const countPresent = ({ presentByRole }: RaidSummary) =>
  Object.values(presentByRole).reduce((total, count) => total + count, 0);

/** Se retirer d'un raid peut en coûter l'accès : il n'y a alors plus de fiche à rendre. */
type RaidIfVisible = RaidDetail | undefined;

/**
 * Actions sur un raid. Chaque écriture renvoie la fiche à jour, si elle reste visible ; proposer des
 * groupes n'écrit rien.
 */
export const raidApi = {
  create: (input: RaidInput) => write('', 'POST', input),
  update: (id: string, patch: RaidPatch) => write(`/${id}`, 'PATCH', patch),
  signUp: (id: string, input: SignupInput) => write(`/${id}/signup`, 'PUT', input),
  withdraw: (id: string) => write<RaidIfVisible>(`/${id}/signup`, 'DELETE'),
  saveRoster: (id: string, roster: RosterInput) => write(`/${id}/roster`, 'PUT', roster),
  proposeRoster: (id: string) => api<RosterProposal>(`/raids/${id}/roster/proposal`),
  publish: (id: string, published: boolean) => write(`/${id}/publication`, 'PUT', { published }),
  /** `postedAt` est la date du dernier message connue de la page. */
  announce: (id: string, postedAt: string | null) => write(`/${id}/discord`, 'POST', { postedAt }),
  takeOver: (id: string) => write(`/${id}/owner`, 'PUT'),
  addManager: (id: string, userId: number) => write(`/${id}/managers/${userId}`, 'PUT'),
  removeManager: (id: string, userId: number) =>
    write<RaidIfVisible>(`/${id}/managers/${userId}`, 'DELETE'),
};

/**
 * Remplace la fiche en cache par celle que renvoie une mutation. Deux réponses peuvent arriver dans le
 * désordre : la plus ancienne ferait réapparaître des joueurs déjà placés.
 */
export async function cacheRaid(queryClient: QueryClient, raid: RaidDetail) {
  const { queryKey } = raidQuery(raid.id);
  // Un rechargement parti avant la mutation rapporterait l'ancien état.
  await queryClient.cancelQueries({ queryKey });
  const shown = queryClient.getQueryData(queryKey)?.roster;
  if (shown && raid.roster && raid.roster.version < shown.version) {
    return queryClient.invalidateQueries({ queryKey });
  }
  queryClient.setQueryData(queryKey, raid);
}

export function useRaidMutation<Raid extends RaidIfVisible, Variables = void>(
  mutationFn: (variables: Variables) => Promise<Raid>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    // Sans fiche, l'accès est perdu, par exemple en se retirant d'un raid d'une autre guilde :
    // recharger le fait dire à la page.
    onSuccess: (raid) =>
      raid ? cacheRaid(queryClient, raid) : queryClient.invalidateQueries({ queryKey: ['raid'] }),
    onError: (error) => {
      if (isGuildOnly(error)) return queryClient.invalidateQueries({ queryKey: ['raid'] });
    },
  });
}
