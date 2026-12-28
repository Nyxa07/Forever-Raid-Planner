import type { Me } from '@frp/shared';
import { queryOptions } from '@tanstack/react-query';
import { api, RequestError } from './api.ts';

export interface Session {
  /** null quand personne n'est connecté. */
  me: Me | null;
  /** La session a pris fin en cours de route : `me` reste, pour garder la page et sa saisie. */
  expired: boolean;
}

/** Session après un refus de l'API : à reconnecter, ou jamais ouverte. */
export const refusedSession = (previous?: Session): Session => {
  const me = previous?.me ?? null;
  return { me, expired: me !== null };
};

const SESSION_KEY = ['session'] as const;

export const sessionQuery = queryOptions({
  queryKey: SESSION_KEY,
  queryFn: async ({ client }): Promise<Session> => {
    try {
      return { me: await api<Me>('/me'), expired: false };
    } catch (err) {
      if (!(err instanceof RequestError) || err.status !== 401) throw err;
      return refusedSession(client.getQueryData<Session>(SESSION_KEY));
    }
  },
  // Sans session, vérifier à chaque retour sur l'onglet : on a pu se connecter dans un autre.
  staleTime: ({ state }) => (state.data?.me && !state.data.expired ? 5 * 60_000 : 0),
});
