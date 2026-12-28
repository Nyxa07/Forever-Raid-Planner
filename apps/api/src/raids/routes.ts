import {
  equipmentSchema,
  publicationInputSchema,
  raidDetailSchema,
  raidInputSchema,
  raidPatchSchema,
  raidSummarySchema,
  rosterInputSchema,
  signupInputSchema,
} from '@frp/shared';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { App, Deps } from '../app.ts';
import { currentUser } from '../auth/routes.ts';
import { createEquipmentReader } from '../characters/equipment.ts';
import { AppError } from '../errors.ts';
import {
  addManager,
  createRaid,
  publishRoster,
  removeManager,
  saveRoster,
  saveSignup,
  updateRaid,
  withdrawSignup,
} from './commands.ts';
import { getInspectableSlug, getRaid, listRaids } from './queries.ts';

const raidParams = z.object({ id: z.string() });
const managerParams = raidParams.extend({ userId: z.coerce.number().int() });
const signupParams = raidParams.extend({ signupId: z.coerce.number().int() });

export function raidRoutes(app: App, { db, blizzard, now }: Deps) {
  const readEquipment = createEquipmentReader(blizzard, now);
  const detail = (req: FastifyRequest, raidId: string) =>
    getRaid(db, raidId, currentUser(req).id, now());
  const response = { 200: raidDetailSchema };

  /** Se retirer peut coûter l'accès au raid : l'action a réussi, mais il n'y a plus de fiche à rendre. */
  const detailIfVisible = (req: FastifyRequest, reply: FastifyReply, raidId: string) => {
    try {
      return detail(req, raidId);
    } catch (err) {
      if (err instanceof AppError && err.code === 'guild_only') return reply.code(204).send();
      throw err;
    }
  };
  const responseIfVisible = { ...response, 204: z.null() };

  app.get(
    '/api/raids',
    { schema: { response: { 200: z.array(raidSummarySchema) } } },
    async (req) => listRaids(db, currentUser(req).id, now()),
  );

  app.post(
    '/api/raids',
    { schema: { body: raidInputSchema, response: { 201: raidDetailSchema } } },
    async (req, reply) => {
      const id = createRaid(db, currentUser(req).id, req.body, now());
      return reply.code(201).send(detail(req, id));
    },
  );

  app.get('/api/raids/:id', { schema: { params: raidParams, response } }, async (req) =>
    detail(req, req.params.id),
  );

  app.patch(
    '/api/raids/:id',
    { schema: { params: raidParams, body: raidPatchSchema, response } },
    async (req) => {
      updateRaid(db, req.params.id, currentUser(req).id, req.body, now());
      return detail(req, req.params.id);
    },
  );

  app.put(
    '/api/raids/:id/signup',
    { schema: { params: raidParams, body: signupInputSchema, response } },
    async (req) => {
      saveSignup(db, req.params.id, currentUser(req).id, req.body, now());
      return detail(req, req.params.id);
    },
  );

  app.delete(
    '/api/raids/:id/signup',
    { schema: { params: raidParams, response: responseIfVisible } },
    async (req, reply) => {
      withdrawSignup(db, req.params.id, currentUser(req).id, now());
      return detailIfVisible(req, reply, req.params.id);
    },
  );

  app.put(
    '/api/raids/:id/roster',
    { schema: { params: raidParams, body: rosterInputSchema, response } },
    async (req) => {
      saveRoster(db, req.params.id, currentUser(req).id, req.body);
      return detail(req, req.params.id);
    },
  );

  app.put(
    '/api/raids/:id/publication',
    { schema: { params: raidParams, body: publicationInputSchema, response } },
    async (req) => {
      publishRoster(db, req.params.id, currentUser(req).id, req.body.published);
      return detail(req, req.params.id);
    },
  );

  app.put(
    '/api/raids/:id/managers/:userId',
    { schema: { params: managerParams, response } },
    async (req) => {
      addManager(db, req.params.id, currentUser(req).id, req.params.userId);
      return detail(req, req.params.id);
    },
  );

  app.delete(
    '/api/raids/:id/managers/:userId',
    { schema: { params: managerParams, response: responseIfVisible } },
    async (req, reply) => {
      removeManager(db, req.params.id, currentUser(req).id, req.params.userId);
      return detailIfVisible(req, reply, req.params.id);
    },
  );

  app.get(
    '/api/raids/:id/signups/:signupId/equipment',
    { schema: { params: signupParams, response: { 200: equipmentSchema } } },
    async (req) => {
      const { id, signupId } = req.params;
      return readEquipment(getInspectableSlug(db, id, signupId, currentUser(req).id));
    },
  );
}
