import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, onTestFinished } from 'vitest';
import { backupDb, purgeBackups } from '../src/db/backup.ts';
import { openDb } from '../src/db/index.ts';
import { character, fakeBlizzard, setup } from './helpers.ts';

function tempDir() {
  const dir = mkdtempSync(join(tmpdir(), 'frp-'));
  onTestFinished(() => rmSync(dir, { recursive: true }));
  return dir;
}

it('garde une copie lisible par jour, sur sept jours', async () => {
  const dir = tempDir();
  const { db, login } = await setup(fakeBlizzard({ 7: [character(1)] }));
  await login('7');

  for (let d = 1; d <= 9; d++) backupDb(db.$client, dir, new Date(`2027-01-0${d}T04:00:00Z`));
  purgeBackups(dir, new Date('2027-01-09T04:00:00Z'));

  const files = readdirSync(dir).sort();
  expect(files).toHaveLength(7);
  expect(files[0]).toBe('app-2027-01-03.db');
  const copy = openDb(join(dir, 'app-2027-01-09.db'));
  expect(await copy.query.characters.findMany()).toMatchObject([{ id: 1 }]);
  copy.$client.close();
});

it('ne remplace pas la copie du jour par une base abîmée depuis', async () => {
  const dir = tempDir();
  const { db, login } = await setup(fakeBlizzard({ 7: [character(1)] }));
  await login('7');
  backupDb(db.$client, dir, new Date('2027-01-09T04:00:00Z'));
  db.$client.exec('delete from characters');
  backupDb(db.$client, dir, new Date('2027-01-09T18:00:00Z'));

  const copy = openDb(join(dir, 'app-2027-01-09.db'));
  expect(await copy.query.characters.findMany()).toHaveLength(1);
  copy.$client.close();
});

it('copie une base existante avant de la migrer, et efface cette copie comme les autres', () => {
  const dir = tempDir();
  const path = join(dir, 'app.db');
  const backups = join(dir, 'backups');
  openDb(path).$client.close();
  openDb(path).$client.close();
  expect(readdirSync(dir)).not.toContain('backups');

  // Comme si la dernière migration venait d'être livrée.
  const db = openDb(path);
  const journal = '__drizzle_migrations';
  const rank = db.$client.prepare(`select count(*) from ${journal}`).pluck().get();
  db.$client.exec(
    `delete from ${journal} where created_at = (select max(created_at) from ${journal})`,
  );
  db.$client.close();
  // La rejouer échoue ou non selon son contenu : seule compte la copie faite avant.
  try {
    openDb(path).$client.close();
  } catch {}
  expect(readdirSync(backups)).toEqual([
    expect.stringMatching(new RegExp(`^app-\\d{4}-\\d{2}-\\d{2}-avant-migration-${rank}\\.db$`)),
  ]);
  purgeBackups(backups, new Date(Date.now() + 7 * 86_400_000));
  expect(readdirSync(backups)).toEqual([]);
});
