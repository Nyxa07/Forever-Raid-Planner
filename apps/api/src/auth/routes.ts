import { randomBytes, timingSafeEqual } from 'node:crypto';
import { type Me, meSchema } from '@frp/shared';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { App, Deps } from '../app.ts';
import { importCharacters } from '../characters/store.ts';
import { AppError } from '../errors.ts';
import { refreshRanks, syncGuilds } from '../guilds/sync.ts';
import {
  createSession,
  deleteSession,
  displayName,
  findSessionUser,
  SESSION_DAYS,
  type UserRow,
  upsertUser,
} from './sessions.ts';

const SESSION_COOKIE = 'frp_session';
const LOGIN_COOKIE = 'frp_login';

declare module 'fastify' {
  interface FastifyRequest {
    user: UserRow | null;
  }
  interface FastifyContextConfig {
    /** Route `/api` accessible sans session. */
    public?: boolean;
  }
}

const unauthenticated = () => new AppError(401, 'unauthenticated', 'Connexion requise');

/** Utilisateur connecté, ou 401. */
export function currentUser(req: FastifyRequest): UserRow {
  if (!req.user) throw unauthenticated();
  return req.user;
}

/** N'accepte qu'un chemin interne, pour ne jamais rediriger vers un autre site. */
export function safeReturnTo(value: string | undefined): string {
  return value && /^\/(?![/\\])[^\\\s]*$/.test(value) ? value : '/';
}

function sameState(a: string, b: string): boolean {
  const [x, y] = [Buffer.from(a), Buffer.from(b)];
  return x.length === y.length && timingSafeEqual(x, y);
}

export function authRoutes(app: App, { db, blizzard, config, now }: Deps) {
  const secure = config.webUrl.startsWith('https:');
  const cookie = { httpOnly: true, sameSite: 'lax', path: '/', secure } as const;

  app.decorateRequest('user', null);
  app.addHook('onRequest', async (req) => {
    const token = req.cookies[SESSION_COOKIE];
    req.user = token ? findSessionUser(db, token, now()) : null;
    // Refus par défaut, avant la lecture du corps : une route oubliée ne devient pas publique.
    const { url, config } = req.routeOptions;
    if (!req.user && url?.startsWith('/api/') && !config.public) throw unauthenticated();
  });

  const limit = { rateLimit: { max: 20, timeWindow: '1 minute' } };

  app.get(
    '/api/auth/login',
    {
      config: { ...limit, public: true },
      schema: { querystring: z.object({ returnTo: z.string().optional() }) },
    },
    async (req, reply) => {
      const state = randomBytes(24).toString('base64url');
      const value = JSON.stringify({ state, returnTo: safeReturnTo(req.query.returnTo) });
      reply.setCookie(LOGIN_COOKIE, value, { ...cookie, maxAge: 600 });
      return reply.redirect(blizzard.authorizeUrl(state));
    },
  );

  /** Revient sur la page demandée, qui dit pourquoi et repropose de se connecter. */
  const fail = (reply: FastifyReply, reason: 'refusee' | 'echec', returnTo = '/') => {
    const target = new URL(returnTo, config.webUrl);
    target.searchParams.set('connexion', reason);
    return reply.redirect(target.toString());
  };

  app.get(
    '/auth/callback',
    {
      config: limit,
      schema: {
        querystring: z.object({
          code: z.string().optional(),
          state: z.string().optional(),
          error: z.string().optional(),
        }),
      },
    },
    async (req, reply) => {
      const pending = readLogin(req.cookies[LOGIN_COOKIE]);
      reply.clearCookie(LOGIN_COOKIE, cookie);
      const { code, state, error } = req.query;
      if (error) return fail(reply, 'refusee', pending?.returnTo);
      if (!pending || !code || !state || !sameState(state, pending.state)) {
        return fail(reply, 'echec', pending?.returnTo);
      }

      let user: UserRow;
      let token: string;
      try {
        token = await blizzard.exchangeCode(code);
        const account = await blizzard.account(token);
        user = upsertUser(db, account.id, account.battletag, now());
      } catch (err) {
        req.log.warn({ err }, 'connexion Battle.net impossible');
        return fail(reply, 'echec', pending.returnTo);
      }

      const target = new URL(pending.returnTo, config.webUrl);
      try {
        importCharacters(db, user.id, await blizzard.accountCharacters(token), now());
        const onError = (err: unknown) => req.log.warn({ err }, 'guilde non lue');
        const sync = { db, blizzard, now, onError };
        // Une requête par guilde : la page suivante connaît déjà ses droits.
        await refreshRanks(sync, user.id);
        // Sans attendre : lire toute une guilde prend une minute ou deux.
        syncGuilds(sync).catch(onError);
      } catch (err) {
        // La connexion reste valable : les personnages déjà connus sont conservés.
        req.log.warn({ err }, 'import des personnages impossible');
        target.searchParams.set('import', 'echec');
      }

      const previous = req.cookies[SESSION_COOKIE];
      if (previous) deleteSession(db, previous);
      reply.setCookie(SESSION_COOKIE, createSession(db, user.id, now()), {
        ...cookie,
        maxAge: SESSION_DAYS * 86_400,
      });
      return reply.redirect(target.toString());
    },
  );

  app.post('/api/auth/logout', { config: { public: true } }, async (req, reply) => {
    const token = req.cookies[SESSION_COOKIE];
    if (token) deleteSession(db, token);
    reply.clearCookie(SESSION_COOKIE, cookie);
    return reply.code(204).send();
  });

  app.get('/api/me', { schema: { response: { 200: meSchema } } }, async (req): Promise<Me> => {
    const user = currentUser(req);
    return { id: user.id, displayName: displayName(user) };
  });
}

function readLogin(value: string | undefined) {
  try {
    return z.object({ state: z.string(), returnTo: z.string() }).parse(JSON.parse(value ?? ''));
  } catch {
    return null;
  }
}
