import { createBlizzardClient } from './blizzard/client.ts';
import { loadConfig } from './config.ts';
import { openDb } from './db/index.ts';
import { serve } from './serve.ts';

const config = loadConfig();
await serve(config, openDb(config.databasePath), createBlizzardClient(config));
