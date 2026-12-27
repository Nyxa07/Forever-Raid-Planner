import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, onTestFinished } from 'vitest';
import { backupDb } from '../src/db/backup.ts';
import { openDb } from '../src/db/index.ts';
import { character, fakeBlizzard, setup } from './helpers.ts';

it('garde une copie lisible par jour, sur sept jours', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'frp-'));
  onTestFinished(() => rmSync(dir, { recursive: true }));
  const { db, login } = await setup(fakeBlizzard({ 7: [character(1)] }));

  for (let d = 1; d <= 9; d++) backupDb(db, dir, new Date(`2027-01-0${d}T04:00:00Z`));
  await login('7');
  backupDb(db, dir, new Date('2027-01-09T18:00:00Z'));

  const files = readdirSync(dir).sort();
  expect(files).toHaveLength(7);
  expect(files[0]).toBe('app-2027-01-03.db');
  const copy = openDb(join(dir, 'app-2027-01-09.db'));
  expect(await copy.query.characters.findMany()).toMatchObject([{ id: 1 }]);
  copy.$client.close();
});
