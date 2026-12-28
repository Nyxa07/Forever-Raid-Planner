import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { expect, it, onTestFinished } from 'vitest';
import { openDb } from '../src/db/index.ts';

const migrations = fileURLToPath(new URL('../drizzle', import.meta.url));

/** Base arrêtée après les `count` premières migrations, remplie par `fill`. */
function oldDb(count: number, fill: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'frp-'));
  onTestFinished(() => rmSync(dir, { recursive: true }));
  const folder = join(dir, 'drizzle');
  cpSync(migrations, folder, { recursive: true });
  const journalPath = join(folder, 'meta/_journal.json');
  const journal = JSON.parse(readFileSync(journalPath, 'utf8'));
  journal.entries = journal.entries.slice(0, count);
  writeFileSync(journalPath, JSON.stringify(journal));

  const path = join(dir, 'app.db');
  const sqlite = new Database(path);
  migrate(drizzle(sqlite), { migrationsFolder: folder });
  sqlite.exec(fill);
  sqlite.close();
  return path;
}

it('reprend les guildes recopiées sur les personnages, sans perdre les inscriptions', async () => {
  const character = (id: number, guild: string, refreshedAt: number) =>
    `insert into characters (id, user_id, name, surname, slug, level, class_id, class_name, race_name, faction, ruleset_name, guild_id, guild_name, refreshed_at) values (${id}, 1, 'Perso${id}', '', 'p${id}', 60, 1, 'Guerrier', 'Orc', 'HORDE', null, ${guild}, ${refreshedAt});`;
  const path = oldDb(
    4,
    `insert into users values (1, 'bnet', 'Nyxa#1', 0);
    ${character(1, "5, 'Ancien nom'", 1)}
    ${character(2, "5, 'Veilleurs'", 2)}
    ${character(3, 'null, null', 3)}
    insert into raids (id, owner_id, title, instance, starts_at, raid_size, guild_id) values ('r', 1, 'Raid', 'other', 0, 5, 5);
    insert into signups values (1, 'r', 1, 2, 'dps', 'present', '', 0);`,
  );
  const db = openDb(path);
  onTestFinished(() => void db.$client.close());
  expect(await db.query.guilds.findMany()).toEqual([
    { id: 5, name: 'Veilleurs', slug: null, syncedAt: null },
  ]);
  const migrated = await db.query.characters.findMany();
  expect(migrated.map((c) => [c.guildId, c.guildAsOf])).toEqual([
    [5, null],
    [5, null],
    [null, null],
  ]);
  expect(await db.query.signups.findMany()).toMatchObject([{ characterId: 2 }]);
  expect(db.$client.pragma('foreign_key_check')).toEqual([]);
});
