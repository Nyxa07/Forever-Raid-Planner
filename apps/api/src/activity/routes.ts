import { guildActivitySchema, playerActivitySchema } from '@frp/shared';
import { z } from 'zod';
import type { App, Deps } from '../app.ts';
import { currentUser } from '../auth/routes.ts';
import { getGuildActivity, getPlayerActivity } from './queries.ts';

export function activityRoutes(app: App, { db, now }: Deps) {
  app.get(
    '/api/guilds/:id/activity',
    {
      schema: {
        params: z.object({ id: z.coerce.number().int() }),
        response: { 200: guildActivitySchema },
      },
    },
    async (req) => getGuildActivity(db, req.params.id, currentUser(req).id, now()),
  );

  app.get(
    '/api/me/activity',
    { schema: { response: { 200: playerActivitySchema } } },
    async (req) => getPlayerActivity(db, currentUser(req).id, now()),
  );
}
