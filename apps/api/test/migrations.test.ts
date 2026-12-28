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

it('répartit les anciens DPS entre mêlée et distance', async () => {
  const [WARRIOR, MAGE, SHAMAN, DRUID] = [1, 8, 7, 11];
  const signup = (id: number, classId: number, role: string, mainTree?: number) => `
    insert into users values (${id}, 'bnet${id}', 'Joueur#${id}', 0);
    insert into characters (id, user_id, name, surname, slug, level, class_id, class_name, race_name, faction, refreshed_at) values (${id}, ${id}, 'Perso${id}', '', 'p${id}', 60, ${classId}, '', '', 'HORDE', 0);
    insert into signups values (${id}, 'r', ${id}, ${id}, '${role}', 'present', '', 0);
    ${
      mainTree
        ? `insert into sheets (character_id, equipment, specializations, professions, complete, checked_at) values (${id}, '[]', '[{"isActive":false,"trees":[{"id":134}]},{"isActive":true,"trees":[{"id":${mainTree}},{"id":373}]}]', '[]', 1, 0);`
        : ''
    }`;
  const path = oldDb(
    5,
    `insert into users values (99, 'bnet', 'Nyxa#1', 0);
    insert into raids (id, owner_id, title, instance, starts_at, raid_size) values ('r', 99, 'Raid', 'other', 0, 40);
    ${signup(1, WARRIOR, 'dps')} ${signup(2, MAGE, 'dps')} ${signup(3, SHAMAN, 'dps', 373)}
    ${signup(4, DRUID, 'dps', 574)} ${signup(5, DRUID, 'dps')} ${signup(6, WARRIOR, 'tank')}`,
  );
  const db = openDb(path);
  onTestFinished(() => void db.$client.close());
  const migrated = await db.query.signups.findMany();
  expect(migrated.map((s) => s.role)).toEqual([
    'melee',
    'ranged',
    'melee',
    'ranged',
    'ranged',
    'tank',
  ]);
  expect(migrated.every((s) => s.spec === null)).toBe(true);
});
