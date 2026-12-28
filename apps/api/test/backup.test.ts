import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, onTestFinished } from 'vitest';
import { backupDb, purgeBackups } from '../src/db/backup.ts';
import { MIGRATIONS, openDb } from '../src/db/index.ts';
import { character, fakeBlizzard, setup } from './helpers.ts';

function tempDir() {
  const dir = mkdtempSync(join(tmpdir(), 'frp-'));
  onTestFinished(() => rmSync(dir, { recursive: true }));
  return dir;
}

/** Copie dans `folder` les migrations de l'app, suivies d'une nouvelle. */
function withNewMigration(folder: string) {
  cpSync(MIGRATIONS, folder, { recursive: true });
  const journalPath = join(folder, 'meta/_journal.json');
  const journal = JSON.parse(readFileSync(journalPath, 'utf8'));
  const last = journal.entries.at(-1);
  journal.entries.push({ ...last, idx: last.idx + 1, when: last.when + 1, tag: 'nouvelle' });
  writeFileSync(journalPath, JSON.stringify(journal));
  writeFileSync(join(folder, 'nouvelle.sql'), 'create table nouvelle (id integer);');
  return folder;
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

  openDb(path, withNewMigration(join(dir, 'drizzle'))).$client.close();
  expect(readdirSync(backups)).toEqual([
    expect.stringMatching(/^app-\d{4}-\d{2}-\d{2}-avant-migration-\d+\.db$/),
  ]);
  purgeBackups(backups, new Date(Date.now() + 7 * 86_400_000));
  expect(readdirSync(backups)).toEqual([]);
});
