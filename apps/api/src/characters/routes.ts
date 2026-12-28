import { characterSheetSchema, ownCharacterSchema } from '@frp/shared';
import { z } from 'zod';
import type { App, Deps } from '../app.ts';
import { currentUser } from '../auth/routes.ts';
import { createSheetOpener } from './sheet.ts';
import { listCharacters } from './store.ts';

export function characterRoutes(app: App, deps: Deps) {
  const openSheet = createSheetOpener(deps);

  app.get(
    '/api/characters',
    { schema: { response: { 200: z.array(ownCharacterSchema) } } },
    async (req) => listCharacters(deps.db, currentUser(req).id),
  );

  app.get(
    '/api/characters/:id/sheet',
    {
      schema: {
        params: z.object({ id: z.coerce.number().int() }),
        response: { 200: characterSheetSchema },
      },
    },
    async (req) => openSheet(req.params.id, currentUser(req).id),
  );
}
