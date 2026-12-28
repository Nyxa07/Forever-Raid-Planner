import { QueryClient } from '@tanstack/react-query';
import { afterEach, expect, it, vi } from 'vitest';
import { refusedSession, sessionQuery } from './session.ts';

const me = { id: 7, displayName: 'Brisefer' };
const answer = (status: number, body: object) =>
  vi.stubGlobal('fetch', async () => Response.json(body, { status }));
const refused = { code: 'unauthenticated', message: 'Connexion requise' };

afterEach(() => vi.unstubAllGlobals());

it("garde le joueur d'une session expirée, puis la rouvre une fois reconnecté", async () => {
  const client = new QueryClient();
  answer(200, me);
  expect(await client.fetchQuery(sessionQuery)).toEqual({ me, expired: false });

  client.setQueryData(sessionQuery.queryKey, refusedSession);
  answer(401, refused);
  expect(await client.fetchQuery(sessionQuery)).toEqual({ me, expired: true });

  answer(200, me);
  expect(await client.fetchQuery(sessionQuery)).toEqual({ me, expired: false });
});

it("ne parle pas d'expiration à qui ne s'est jamais connecté", async () => {
  answer(401, refused);
  const client = new QueryClient();
  expect(await client.fetchQuery(sessionQuery)).toEqual({ me: null, expired: false });
});
