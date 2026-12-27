import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core';
import * as schema from './schema.ts';

const migrationsFolder = fileURLToPath(new URL('../../drizzle', import.meta.url));

/** Ouvre la base et applique les migrations. `:memory:` convient aux tests. */
export function openDb(path: string) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const sqlite = new Database(path);
  sqlite.pragma('journal_mode = WAL');
  const db = drizzle(sqlite, { schema });
  // SQLite ne change une contrainte qu'en recréant la table : clés étrangères actives, supprimer
  // l'ancienne effacerait en cascade tout ce qui en dépend.
  sqlite.pragma('foreign_keys = OFF');
  migrate(db, { migrationsFolder });
  sqlite.pragma('foreign_keys = ON');
  return db;
}

export type Db = ReturnType<typeof openDb>;

/** La base ou une transaction en cours : une même lecture sert dans les deux. */
export type DbOrTx = BaseSQLiteDatabase<'sync', Database.RunResult, typeof schema>;
