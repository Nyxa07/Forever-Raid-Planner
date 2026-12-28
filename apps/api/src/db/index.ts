import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core';
import { backupBeforeMigration, backupDirOf } from './backup.ts';
import * as schema from './schema.ts';

export const MIGRATIONS = fileURLToPath(new URL('../../drizzle', import.meta.url));

/** Nombre de migrations déjà appliquées ; 0 pour une base neuve. */
function appliedMigrations(sqlite: Database.Database): number {
  const table = '__drizzle_migrations';
  const exists = sqlite.prepare('select 1 from sqlite_master where name = ?').get(table);
  if (!exists) return 0;
  return sqlite.prepare(`select count(*) from ${table}`).pluck().get() as number;
}

/**
 * Ouvre la base et applique les migrations, après une copie si elle contient déjà des données.
 * `:memory:` convient aux tests.
 */
export function openDb(path: string, migrationsFolder = MIGRATIONS) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const sqlite = new Database(path);
  sqlite.pragma('journal_mode = WAL');
  const db = drizzle(sqlite, { schema });
  const applied = appliedMigrations(sqlite);
  if (applied > 0 && applied < readMigrationFiles({ migrationsFolder }).length) {
    backupBeforeMigration(sqlite, backupDirOf(path), new Date(), applied + 1);
  }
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
