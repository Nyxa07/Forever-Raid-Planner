import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const envSchema = z.object({
  CLIENT_ID: z.string().min(1),
  CLIENT_SECRET: z.string().min(1),
  API_PORT: z.coerce.number().int().default(4000),
  WEB_PORT: z.coerce.number().int().default(8000),
  BNET_REGION: z.enum(['eu', 'us', 'kr', 'tw']).default('eu'),
  DATABASE_PATH: z.string().default('./data/app.db'),
});

export interface Config {
  clientId: string;
  clientSecret: string;
  region: string;
  apiPort: number;
  /** Origine du front, sans barre finale. */
  webUrl: string;
  /** Doit être déclarée à l'identique sur le portail développeur Battle.net. */
  redirectUri: string;
  databasePath: string;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    // Noms des variables seulement : leurs valeurs peuvent être secrètes.
    const names = parsed.error.issues.map((i) => i.path.join('.')).join(', ');
    throw new Error(`Configuration invalide dans .env : ${names}`);
  }
  const e = parsed.data;
  const root = new URL('../../../', import.meta.url);
  return {
    clientId: e.CLIENT_ID,
    clientSecret: e.CLIENT_SECRET,
    region: e.BNET_REGION,
    apiPort: e.API_PORT,
    webUrl: `http://localhost:${e.WEB_PORT}`,
    redirectUri: `http://localhost:${e.API_PORT}/auth/callback`,
    databasePath: fileURLToPath(new URL(e.DATABASE_PATH, root)),
  };
}
