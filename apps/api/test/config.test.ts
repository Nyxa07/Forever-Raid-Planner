import { expect, it } from 'vitest';
import { loadConfig } from '../src/config.ts';

const env = { CLIENT_ID: 'id', CLIENT_SECRET: 'secret' };

it('écoute en local par défaut', () => {
  expect(loadConfig(env)).toMatchObject({
    host: 'localhost',
    webUrl: 'http://localhost:8100',
    redirectUri: 'http://localhost:4100/auth/callback',
    behindProxy: false,
  });
});

it("sert le front et l'API sous la même adresse une fois hébergée", () => {
  expect(loadConfig({ ...env, PUBLIC_URL: 'https://raid.example.com/' })).toMatchObject({
    webUrl: 'https://raid.example.com',
    redirectUri: 'https://raid.example.com/auth/callback',
    behindProxy: true,
  });
});

it('refuse une adresse publique sans HTTPS, sans citer sa valeur', () => {
  expect(() => loadConfig({ ...env, PUBLIC_URL: 'http://raid.example.com' })).toThrow(
    /^Configuration invalide dans \.env : PUBLIC_URL$/,
  );
});
