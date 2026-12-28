import { expect, it } from 'vitest';
import type { BlizzardClient } from '../src/blizzard/client.ts';
import type { Db } from '../src/db/index.ts';
import { runMaintenance } from '../src/maintenance.ts';
import { character, fakeBlizzard, setup, sheet, VEILLEURS } from './helpers.ts';

const days = (from: Date, n: number) => new Date(from.getTime() + n * 86_400_000);
const maintain = (db: Db, blizzard: BlizzardClient, at: Date, errors: unknown[] = []) =>
  runMaintenance({ db, blizzard, now: () => at, onError: (err) => errors.push(err) });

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
