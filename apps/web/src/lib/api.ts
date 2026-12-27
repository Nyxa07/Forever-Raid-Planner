import type { ApiError, Character, Me } from '@frp/shared';
import { queryOptions } from '@tanstack/react-query';

/** Échec renvoyé par l'API, avec un message affichable tel quel. */
export class RequestError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, { code, message }: ApiError) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      ...(body !== undefined && {
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      }),
    });
  } catch {
    throw new RequestError(0, { code: 'offline', message: 'Serveur injoignable' });
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new RequestError(res.status, data ?? { code: 'error', message: 'Erreur inattendue' });
  }
  return data as T;
}

export const meQuery = queryOptions({
  queryKey: ['me'],
  /** null quand personne n'est connecté. */
  queryFn: () =>
    api<Me>('/me').catch((err: unknown) => {
      if (err instanceof RequestError && err.status === 401) return null;
      throw err;
    }),
  staleTime: 5 * 60_000,
});

export const charactersQuery = queryOptions({
  queryKey: ['characters'],
  queryFn: () => api<Character[]>('/characters'),
});

/** Adresse de connexion ; c'est aussi elle qui réimporte les personnages. */
export function loginUrl(returnTo: string): string {
  return `/api/auth/login?returnTo=${encodeURIComponent(returnTo)}`;
}
