import { guildDetailSchema, guildSettingsSchema } from '@frp/shared';
import { z } from 'zod';
import type { App, Deps } from '../app.ts';
import { currentUser } from '../auth/routes.ts';
import { listGuilds } from './queries.ts';
import { saveGuildSettings } from './rights.ts';

export function guildRoutes(app: App, { db }: Deps) {
  app.get(
    '/api/guilds',
    { schema: { response: { 200: z.array(guildDetailSchema) } } },
    async (req) => listGuilds(db, currentUser(req).id),
  );

  app.put(
    '/api/guilds/:id/settings',
    {
      schema: {
        params: z.object({ id: z.coerce.number().int() }),
        body: guildSettingsSchema,
        response: { 200: guildSettingsSchema },
      },
    },
    async (req) => {
      saveGuildSettings(db, req.params.id, currentUser(req).id, req.body);
      return req.body;
    },
  );
}
