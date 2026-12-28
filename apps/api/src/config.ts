import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const isHttpsOrigin = (value: string) =>
  URL.canParse(value) && value.startsWith('https:') && new URL(value).origin === value;

const envSchema = z.object({
  CLIENT_ID: z.string().min(1),
  CLIENT_SECRET: z.string().min(1),
  API_PORT: z.coerce.number().int().default(4100),
  WEB_PORT: z.coerce.number().int().default(8100),
  API_HOST: z.string().default('localhost'),
  // Caddy lit une barre finale comme un chemin, et ne servirait alors que lui.
  PUBLIC_URL: z
    .string()
    .refine(isHttpsOrigin, 'attendu : https://<domaine>, sans barre finale ni chemin')
    .optional(),
  BNET_REGION: z.enum(['eu', 'us', 'kr', 'tw']).default('eu'),
  DATABASE_PATH: z.string().default('./data/app.db'),
});

export interface Config {
  clientId: string;
  clientSecret: string;
  region: string;
  host: string;
  apiPort: number;
  /** Origine du front, sans barre finale. */
  webUrl: string;
  /** Doit être déclarée à l'identique sur le portail développeur Battle.net. */
  redirectUri: string;
  /** Hébergée : l'adresse du visiteur est dans l'en-tête `X-Forwarded-For`. */
  behindProxy: boolean;
  databasePath: string;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    // Noms des variables et format attendu seulement : leurs valeurs peuvent être secrètes.
    const names = parsed.error.issues
      .map((i) => i.path.join('.') + (i.code === 'custom' ? ` (${i.message})` : ''))
      .join(', ');
    throw new Error(`Configuration invalide dans .env : ${names}`);
  }
  const e = parsed.data;
  const root = new URL('../../../', import.meta.url);
  const publicUrl = e.PUBLIC_URL;
  return {
    clientId: e.CLIENT_ID,
    clientSecret: e.CLIENT_SECRET,
    region: e.BNET_REGION,
    host: e.API_HOST,
    apiPort: e.API_PORT,
    webUrl: publicUrl ?? `http://localhost:${e.WEB_PORT}`,
    redirectUri: `${publicUrl ?? `http://localhost:${e.API_PORT}`}/auth/callback`,
    behindProxy: publicUrl !== undefined,
    databasePath: fileURLToPath(new URL(e.DATABASE_PATH, root)),
  };
}
