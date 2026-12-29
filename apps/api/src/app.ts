import cookie from '@fastify/cookie';
import rateLimit from '@fastify/rate-limit';
import Fastify, {
  type FastifyBaseLogger,
  type FastifyInstance,
  type FastifyServerOptions,
  type RawReplyDefaultExpression,
  type RawRequestDefaultExpression,
  type RawServerDefault,
} from 'fastify';
import {
  hasZodFastifySchemaValidationErrors,
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from 'fastify-type-provider-zod';
import { activityRoutes } from './activity/routes.ts';
import { authRoutes } from './auth/routes.ts';
import type { BlizzardClient } from './blizzard/client.ts';
import { characterRoutes } from './characters/routes.ts';
import type { Config } from './config.ts';
import type { Db } from './db/index.ts';
import type { DiscordClient } from './discord.ts';
import { AppError } from './errors.ts';
import { guildRoutes } from './guilds/routes.ts';
import { raidRoutes } from './raids/routes.ts';

/** Tout ce dont les routes dépendent, remplaçable dans les tests. */
export interface Deps {
  db: Db;
  blizzard: BlizzardClient;
  discord: DiscordClient;
  config: Pick<Config, 'webUrl' | 'behindProxy'>;
  now: () => Date;
}

export type App = FastifyInstance<
  RawServerDefault,
  RawRequestDefaultExpression,
  RawReplyDefaultExpression,
  FastifyBaseLogger,
  ZodTypeProvider
>;

export async function buildApp(
  deps: Deps,
  logger: FastifyServerOptions['logger'] = false,
): Promise<App> {
  const app: App = Fastify({
    logger,
    trustProxy: deps.config.behindProxy,
  }).withTypeProvider<ZodTypeProvider>();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  app.setErrorHandler((err, req, reply) => {
    if (err instanceof AppError) {
      if (err.status >= 500) req.log.warn({ err: err.cause }, err.code);
      return reply.code(err.status).send({ code: err.code, message: err.message });
    }
    if (hasZodFastifySchemaValidationErrors(err)) {
      return reply.code(400).send({ code: 'invalid', message: 'Données invalides' });
    }
    const status = (err as { statusCode?: number }).statusCode ?? 500;
    if (status === 429) {
      return reply
        .code(429)
        .send({ code: 'rate_limited', message: 'Trop de requêtes, patiente un instant' });
    }
    if (status >= 500) req.log.error({ err }, 'erreur inattendue');
    return reply
      .code(status)
      .send({ code: 'error', message: status >= 500 ? 'Erreur interne' : 'Requête refusée' });
  });
  app.setNotFoundHandler((_req, reply) =>
    reply.code(404).send({ code: 'not_found', message: 'Page introuvable' }),
  );

  await app.register(cookie);
  await app.register(rateLimit, { max: 600, timeWindow: '1 minute' });

  // Le cookie est SameSite=Lax ; ce contrôle couvre aussi les autres ports de localhost.
  app.addHook('onRequest', async (req) => {
    if (req.method === 'GET' || req.method === 'HEAD') return;
    if (req.headers.origin !== deps.config.webUrl) {
      throw new AppError(403, 'bad_origin', 'Origine refusée');
    }
  });

  authRoutes(app, deps);
  characterRoutes(app, deps);
  guildRoutes(app, deps);
  raidRoutes(app, deps);
  activityRoutes(app, deps);
  return app;
}
