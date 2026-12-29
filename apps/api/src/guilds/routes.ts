import { guildDetailSchema, guildSettingsSchema, webhookInputSchema } from '@frp/shared';
import { z } from 'zod';
import type { App, Deps } from '../app.ts';
import { currentUser } from '../auth/routes.ts';
import { listGuilds } from './queries.ts';
import { saveGuildSettings } from './rights.ts';
import { linkWebhook, unlinkWebhook } from './webhook.ts';

const guildParams = z.object({ id: z.coerce.number().int() });

export function guildRoutes(app: App, { db, discord }: Deps) {
  app.get(
    '/api/guilds',
    { schema: { response: { 200: z.array(guildDetailSchema) } } },
    async (req) => listGuilds(db, currentUser(req).id),
  );

  app.put(
    '/api/guilds/:id/settings',
    {
      schema: {
        params: guildParams,
        body: guildSettingsSchema,
        response: { 200: guildSettingsSchema },
      },
    },
    async (req) => {
      saveGuildSettings(db, req.params.id, currentUser(req).id, req.body);
      return req.body;
    },
  );

  app.put(
    '/api/guilds/:id/discord',
    {
      // Chaque essai interroge Discord, qui bloque un serveur aux trop nombreuses demandes refusées.
      config: { rateLimit: { max: 20, timeWindow: '1 minute' } },
      schema: { params: guildParams, body: webhookInputSchema },
    },
    async (req, reply) => {
      await linkWebhook({ db, discord }, req.params.id, currentUser(req).id, req.body.url);
      return reply.code(204).send();
    },
  );

  app.delete('/api/guilds/:id/discord', { schema: { params: guildParams } }, async (req, reply) => {
    unlinkWebhook(db, req.params.id, currentUser(req).id);
    return reply.code(204).send();
  });
}
