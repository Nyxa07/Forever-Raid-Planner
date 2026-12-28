import { expect, it } from 'vitest';
import type { BlizzardClient } from '../src/blizzard/client.ts';
import type { Db } from '../src/db/index.ts';
import { runMaintenance } from '../src/maintenance.ts';
import type { ItemLevels } from '../src/wowsims.ts';
import { character, fakeBlizzard, setup, sheet, VEILLEURS } from './helpers.ts';

const days = (from: Date, n: number) => new Date(from.getTime() + n * 86_400_000);
const maintain = (
  db: Db,
  blizzard: BlizzardClient,
  at: Date,
  errors: unknown[] = [],
  fetchItemLevels = async (): Promise<ItemLevels> => new Map(),
) =>
  runMaintenance({
    db,
    blizzard,
    fetchItemLevels,
    now: () => at,
    onError: (err) => errors.push(err),
  });

it('relit sans attendre la guilde restée inconnue à la connexion', async () => {
  const blizzard = fakeBlizzard({ 7: [character(1)] });
  const { db, clock, login } = await setup(blizzard);
  await login('7');
  blizzard.character = async () => character(1, { guild: VEILLEURS });
  await maintain(db, blizzard, days(clock.now, 0.1));
  expect(await db.query.characters.findMany()).toMatchObject([{ guildId: 5 }]);
});

it('rafraîchit les personnages retrouvés et efface les données trop anciennes', async () => {
  const blizzard = fakeBlizzard({ 7: [character(1), character(2)], 8: [character(3)] });
  // 1 existe toujours ; le nom de 2 a été repris par un autre personnage ; 3 est introuvable.
  blizzard.character = async (slug) => {
    if (slug === 'perso1-test') return character(1, { level: 61, guild: null });
    if (slug === 'perso2-test') return character(99);
    return null;
  };
  blizzard.sheet = async () => sheet(['HEAD:60']);
  const { db, clock, login } = await setup(blizzard);
  await login('7');
  await login('8');
  const start = clock.now;

  const errors: unknown[] = [];
  await maintain(db, blizzard, days(start, 21), errors);
  expect(await db.query.characters.findMany()).toHaveLength(3);
  expect((await db.query.sheets.findMany()).map((s) => s.characterId)).toEqual([1]);

  blizzard.character = async () => Promise.reject(new Error('panne'));
  await maintain(db, blizzard, days(start, 30), errors);
  expect(errors).toHaveLength(3);
  expect(await db.query.characters.findMany()).toMatchObject([{ id: 1, level: 61 }]);
  expect((await db.query.users.findMany()).map((u) => u.battletag)).toEqual([null, null]);
  expect(await db.query.sessions.findMany()).toEqual([]);

  await maintain(db, blizzard, days(start, 44));
  expect(await db.query.sheets.findMany()).toEqual([]);
});

it('complète chaque jour les niveaux que Blizzard ne publie pas, sans remplacer les siens', async () => {
  const blizzard = fakeBlizzard({ 7: [character(1)] });
  blizzard.character = async () => character(1, { guild: null });
  blizzard.sheet = async () => sheet(['HEAD:1', 'LEGS:2', 'FEET:3']);
  const asked: number[] = [];
  blizzard.item = async (id) => {
    asked.push(id);
    return { level: id === 1 ? 60 : null, iconUrl: 'https://render.test/i.jpg' };
  };
  const { db, clock, login } = await setup(blizzard);
  const player = await login('7');
  const levels = async () => {
    const { equipment } = (await player.call('GET', '/api/characters/1/sheet')).json();
    return equipment.items.map((item: { itemLevel: number | null }) => item.itemLevel);
  };
  expect(await levels()).toEqual([60, null, null]);

  let calls = 0;
  const reading = (list: [number, number][]) => async () => {
    calls++;
    return new Map(list);
  };
  const start = clock.now;
  const errors: unknown[] = [];
  const run = (at: number, read: () => Promise<ItemLevels>) =>
    maintain(db, blizzard, days(start, at), errors, read);
  await run(
    0,
    reading([
      [1, 99],
      [2, 70],
    ]),
  );
  expect(await levels()).toEqual([60, 70, null]);
  // Un redémarrage ne relit rien ; une panne garde les niveaux connus, comme une liste incomplète.
  await run(0.1, reading([[2, 1]]));
  expect(calls).toBe(1);
  await run(1, async () => Promise.reject(new Error('panne')));
  expect(errors).toHaveLength(1);
  expect(await levels()).toEqual([60, 70, null]);
  await run(1, reading([[3, 80]]));
  expect(await levels()).toEqual([60, 70, 80]);
  await run(2, reading([[2, 71]]));
  expect(await levels()).toEqual([60, 71, 80]);

  // Rien ne manque plus : Blizzard n'est plus interrogé sur ces objets.
  asked.length = 0;
  await run(10, reading([[2, 71]]));
  expect(asked).toEqual([]);
});
