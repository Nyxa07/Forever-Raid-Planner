import { rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { type Config, loadConfig } from '../src/config.ts';

/** Dossier à part : ni les réinitialisations ni les sauvegardes d'ici ne touchent une vraie base. */
const DATA_DIR = './data/dev';

export interface DevConfig extends Config {
  /** Faux sans identifiants Battle.net : seuls les joueurs fictifs peuvent alors se connecter. */
  hasBattleNet: boolean;
}

/** Configuration locale, qui se passe de `.env`. */
export function loadDevConfig(env: NodeJS.ProcessEnv = process.env): DevConfig {
  // On s'y connecte sans mot de passe : ce serveur ne doit jamais être joignable d'ailleurs.
  if (env.PUBLIC_URL) {
    throw new Error('PUBLIC_URL est renseignée : le serveur de développement reste en local');
  }
  const hasBattleNet = Boolean(env.CLIENT_ID && env.CLIENT_SECRET);
  const config = loadConfig({
    ...env,
    ...(!hasBattleNet && { CLIENT_ID: 'aucun', CLIENT_SECRET: 'aucun' }),
    API_HOST: 'localhost',
    DATABASE_PATH: `${DATA_DIR}/app.db`,
  });
  return { ...config, hasBattleNet };
}

export function deleteDevData() {
  const dir = fileURLToPath(new URL(DATA_DIR, new URL('../../../', import.meta.url)));
  rmSync(dir, { recursive: true, force: true });
}
