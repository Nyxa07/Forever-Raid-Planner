import { guildDetailSchema } from '@frp/shared';
import { z } from 'zod';
import type { App, Deps } from '../app.ts';
import { currentUser } from '../auth/routes.ts';
import { listGuilds } from './queries.ts';

export function guildRoutes(app: App, { db }: Deps) {
  app.get(
    '/api/guilds',
    { schema: { response: { 200: z.array(guildDetailSchema) } } },
    async (req) => listGuilds(db, currentUser(req).id),
  );
}
