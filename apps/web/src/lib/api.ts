import type { ApiError, Character } from '@frp/shared';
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

/**
 * Au-delà, la requête est abandonnée : un réseau figé bloquerait la page. Lire un équipement demande
 * à l'API d'interroger Blizzard, d'où un délai plus long.
 */
const TIMEOUT_MS = { read: 40_000, write: 15_000 };

export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      signal: AbortSignal.timeout(method === 'GET' ? TIMEOUT_MS.read : TIMEOUT_MS.write),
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

export const charactersQuery = queryOptions({
  queryKey: ['characters'],
  queryFn: () => api<Character[]>('/characters'),
});

/** Adresse de connexion ; c'est aussi elle qui réimporte les personnages. */
export function loginUrl(returnTo: string): string {
  return `/api/auth/login?returnTo=${encodeURIComponent(returnTo)}`;
}
