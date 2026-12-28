import { expect, it } from 'vitest';
import { runMaintenance } from '../src/maintenance.ts';
import { character, fakeBlizzard, setup } from './helpers.ts';

const days = (from: Date, n: number) => new Date(from.getTime() + n * 86_400_000);

it('relit sans attendre la guilde restée inconnue à la connexion', async () => {
  const blizzard = fakeBlizzard({ 7: [character(1)] });
  const { db, clock, login } = await setup(blizzard);
  await login('7');
  blizzard.character = async () => character(1, { guildId: 5, guildName: 'Veilleurs' });
  await runMaintenance(db, blizzard, days(clock.now, 0.1), () => {});
  expect(await db.query.characters.findMany()).toMatchObject([{ guildId: 5 }]);
});

it('rafraîchit les personnages retrouvés et efface les données trop anciennes', async () => {
  const blizzard = fakeBlizzard({ 7: [character(1), character(2)], 8: [character(3)] });
  // 1 existe toujours ; le nom de 2 a été repris par un autre personnage ; 3 est introuvable.
  blizzard.character = async (slug) => {
    if (slug === 'perso1-test')
      return character(1, { level: 61, guildId: 5, guildName: 'Veilleurs' });
    if (slug === 'perso2-test') return character(99);
    return null;
  };
  const { db, clock, login } = await setup(blizzard);
  await login('7');
  await login('8');
  const start = clock.now;

  const errors: unknown[] = [];
  const onError = (err: unknown) => errors.push(err);
  await runMaintenance(db, blizzard, days(start, 21), onError);
  expect(await db.query.characters.findMany()).toHaveLength(3);

  blizzard.character = async () => Promise.reject(new Error('panne'));
  await runMaintenance(db, blizzard, days(start, 30), onError);
  expect(errors).toHaveLength(3);
  expect(await db.query.characters.findMany()).toMatchObject([{ id: 1, level: 61, guildId: 5 }]);
  expect((await db.query.users.findMany()).map((u) => u.battletag)).toEqual([null, null]);
  expect(await db.query.sessions.findMany()).toEqual([]);
});
