import { dirname, join } from 'node:path';
import { buildApp } from './app.ts';
import { createBlizzardClient } from './blizzard/client.ts';
import { loadConfig } from './config.ts';
import { backupDb } from './db/backup.ts';
import { openDb } from './db/index.ts';
import { runMaintenance } from './maintenance.ts';

const config = loadConfig();
const db = openDb(config.databasePath);
const blizzard = createBlizzardClient(config);

const app = await buildApp(
  { db, blizzard, config, now: () => new Date() },
  {
    level: 'info',
    serializers: {
      // Sans la query string : l'adresse de retour OAuth contient un code de connexion.
      req: (req) => ({ method: req.method, url: req.url?.split('?')[0] }),
    },
  },
);

const backupDir = join(dirname(config.databasePath), 'backups');
const maintain = async () => {
  try {
    await runMaintenance(db, blizzard, new Date(), (err) =>
      app.log.warn({ err }, 'personnage non rafraîchi'),
    );
    // Après la purge, pour ne pas sauvegarder des données à effacer.
    backupDb(db, backupDir, new Date());
  } catch (err) {
    app.log.error({ err }, 'maintenance');
  }
};
void maintain();
setInterval(maintain, 86_400_000).unref();

await app.listen({ port: config.apiPort, host: config.host });
