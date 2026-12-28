import { existsSync, mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type Database from 'better-sqlite3';
import { BACKUP_DAYS } from '../blizzard/retention.ts';

const NAME = /^app-(\d{4}-\d{2}-\d{2})(-avant-migration-\d+)?\.db$/;
const day = (date: Date) => date.toISOString().slice(0, 10);

/** Les copies vivent à côté de la base. */
export const backupDirOf = (databasePath: string) => join(dirname(databasePath), 'backups');

/**
 * Copie la base dans `dir`. La première copie du jour est gardée : après une erreur, un redémarrage
 * ne doit pas la remplacer par une base abîmée.
 */
export function backupDb(sqlite: Database.Database, dir: string, now: Date, suffix = '') {
  const file = join(dir, `app-${day(now)}${suffix}.db`);
  if (existsSync(file)) return;
  mkdirSync(dir, { recursive: true });
  const partial = join(dir, 'app.partial');
  rmSync(partial, { force: true });
  sqlite.prepare('VACUUM INTO ?').run(partial);
  // Renommée une fois complète : un arrêt en cours de copie ne laisse pas de sauvegarde tronquée.
  renameSync(partial, file);
}

/** Copie à part, avant d'appliquer la migration de ce rang. */
export const backupBeforeMigration = (
  sqlite: Database.Database,
  dir: string,
  now: Date,
  rank: number,
) => backupDb(sqlite, dir, now, `-avant-migration-${rank}`);

/** Ne garde que les derniers jours. À part de la copie, qui peut échouer : ces données expirent. */
export function purgeBackups(dir: string, now: Date) {
  if (!existsSync(dir)) return;
  const oldest = day(new Date(now.getTime() - (BACKUP_DAYS - 1) * 86_400_000));
  for (const file of readdirSync(dir)) {
    const date = NAME.exec(file)?.[1];
    if (date && date < oldest) rmSync(join(dir, file));
  }
}
