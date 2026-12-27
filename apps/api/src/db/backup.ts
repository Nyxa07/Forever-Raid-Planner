import { mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { BACKUP_DAYS } from '../blizzard/retention.ts';
import type { Db } from './index.ts';

const NAME = /^app-(\d{4}-\d{2}-\d{2})\.db$/;
const day = (date: Date) => date.toISOString().slice(0, 10);

/** Copie la base dans `dir`, un fichier par jour, et n'y garde que les derniers jours. */
export function backupDb(db: Db, dir: string, now: Date) {
  mkdirSync(dir, { recursive: true });
  const partial = join(dir, 'app.partial');
  rmSync(partial, { force: true });
  db.$client.prepare('VACUUM INTO ?').run(partial);
  // Renommée une fois complète : un arrêt en cours de copie n'abîme pas la sauvegarde du jour.
  renameSync(partial, join(dir, `app-${day(now)}.db`));

  const oldest = day(new Date(now.getTime() - (BACKUP_DAYS - 1) * 86_400_000));
  for (const file of readdirSync(dir)) {
    const date = NAME.exec(file)?.[1];
    if (date && date < oldest) rmSync(join(dir, file));
  }
}
