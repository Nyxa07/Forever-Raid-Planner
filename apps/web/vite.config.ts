import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  // Les ports seulement : les identifiants Battle.net du même .env restent hors du front.
  const root = fileURLToPath(new URL('../..', import.meta.url));
  const env = loadEnv(mode, root, ['WEB_PORT', 'API_PORT']);
  return {
    plugins: [react(), tailwindcss()],
    server: {
      host: 'localhost',
      port: Number(env.WEB_PORT || 8000),
      strictPort: true,
      proxy: { '/api': `http://localhost:${env.API_PORT || 4000}` },
    },
  };
});
