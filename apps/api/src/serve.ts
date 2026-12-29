import { type App, buildApp } from './app.ts';
import type { BlizzardClient } from './blizzard/client.ts';
import type { Config } from './config.ts';
import { backupDb, backupDirOf, purgeBackups } from './db/backup.ts';
import type { Db } from './db/index.ts';
import { createDiscordClient } from './discord.ts';
import { runMaintenance } from './maintenance.ts';
import { fetchItemLevels } from './wowsims.ts';

const DAY_MS = 86_400_000;

/**
 * Lance l'API et son entretien quotidien. Commun au vrai serveur et à celui de développement, qui
 * ajoute ses propres routes avec `extend`.
 */
export async function serve(
  config: Config,
  db: Db,
  blizzard: BlizzardClient,
  extend?: (app: App) => void,
) {
  const app = await buildApp(
    { db, blizzard, discord: createDiscordClient(), config, now: () => new Date() },
    {
      level: 'info',
      serializers: {
        // Sans la query string : l'adresse de retour OAuth contient un code de connexion.
        req: (req) => ({ method: req.method, url: req.url?.split('?')[0] }),
      },
    },
  );
  extend?.(app);

  const backupDir = backupDirOf(config.databasePath);
  const maintain = async () => {
    try {
      // D'abord : même si la suite échoue, ces données doivent disparaître à temps.
      purgeBackups(backupDir, new Date());
      const onError = (err: unknown) => app.log.warn({ err }, 'données non rafraîchies');
      await runMaintenance({ db, blizzard, fetchItemLevels, now: () => new Date(), onError });
      // Après la purge, pour ne pas sauvegarder des données à effacer.
      backupDb(db.$client, backupDir, new Date());
    } catch (err) {
      app.log.error({ err }, 'maintenance');
    }
  };
  void maintain();
  setInterval(maintain, DAY_MS).unref();

  await app.listen({ port: config.apiPort, host: config.host });
}
