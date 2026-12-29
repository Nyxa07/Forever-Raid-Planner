/**
 * Serveur de développement : celui de `src/server.ts`, avec des joueurs fictifs en plus. Hors de
 * `src/` et donc de l'image Docker, pour qu'aucun réglage du vrai serveur ne permette de se passer
 * de la connexion Battle.net.
 */
import { createBlizzardClient } from '../src/blizzard/client.ts';
import { openDb } from '../src/db/index.ts';
import { serve } from '../src/serve.ts';
import { withFictionalPlayers } from './blizzard.ts';
import { loadDevConfig } from './config.ts';
import { devRoutes, loginPage } from './routes.ts';
import { seed } from './seed.ts';

const config = loadDevConfig();
const db = openDb(config.databasePath);
seed(db, new Date());

const battleNet = createBlizzardClient(config);
await serve(config, db, withFictionalPlayers(battleNet, loginPage(config.apiPort)), (app) =>
  devRoutes(app, {
    db,
    webUrl: config.webUrl,
    battleNetUrl: config.hasBattleNet ? battleNet.authorizeUrl : null,
    now: () => new Date(),
  }),
);
