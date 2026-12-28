import { describe, expect, it } from 'vitest';
import { character, fakeBlizzard, setup, WEB } from './helpers.ts';

describe('connexion Battle.net', () => {
  it('connecte, importe les personnages et revient sur la page demandée', async () => {
    const { login } = await setup(
      fakeBlizzard({
        7: [character(1, { level: 12 }), character(2, { name: 'Luvia', surname: 'Stav' })],
      }),
    );
    const { call, location } = await login('7', '/raids/abc');

    expect(location).toBe(`${WEB}/raids/abc`);
    expect((await call('GET', '/api/me')).json()).toMatchObject({ displayName: 'Joueur7' });
    const names = (await call('GET', '/api/characters'))
      .json()
      .map((c: { fullName: string }) => c.fullName);
    expect(names).toEqual(['Luvia Stav', 'Perso1 Test']);
  });

  it('refuse un retour dont le state ne correspond pas au navigateur', async () => {
    const { app } = await setup();
    const res = await app.inject({ url: '/auth/callback', query: { code: '7', state: 'volé' } });
    expect(res.headers.location).toBe(`${WEB}/?connexion=echec`);
    expect(res.cookies.some((c) => c.name === 'frp_session')).toBe(false);
  });

  it('revient sur la page demandée quand la connexion est refusée ou échoue', async () => {
    const blizzard = fakeBlizzard();
    const { app, login } = await setup(blizzard);
    const start = await app.inject({ url: '/api/auth/login', query: { returnTo: '/raids/abc' } });
    const [pending] = start.cookies;
    const refused = await app.inject({
      url: '/auth/callback',
      query: { error: 'access_denied' },
      cookies: { [pending?.name ?? '']: pending?.value ?? '' },
    });
    expect(refused.headers.location).toBe(`${WEB}/raids/abc?connexion=refusee`);

    blizzard.exchangeCode = async () => Promise.reject(new Error('panne'));
    expect((await login('7', '/raids/abc')).location).toBe(`${WEB}/raids/abc?connexion=echec`);
  });

  it.each(['//pirate.test', '/\\pirate.test', 'https://pirate.test'])(
    'ne redirige jamais vers un autre site (%s)',
    async (returnTo) => {
      const { login } = await setup();
      expect((await login('7', returnTo)).location).toBe(`${WEB}/`);
    },
  );

  it('garde les personnages connus quand Blizzard échoue ou renvoie une liste incomplète', async () => {
    const blizzard = fakeBlizzard({ 7: [character(1)] });
    const { login } = await setup(blizzard);
    await login('7');

    blizzard.accountCharacters = async () => ({ characters: [character(2)], complete: false });
    const partial = await login('7');
    expect((await partial.call('GET', '/api/characters')).json()).toHaveLength(2);

    blizzard.accountCharacters = async () => Promise.reject(new Error('panne'));
    const failed = await login('7');
    expect(failed.location).toBe(`${WEB}/?import=echec`);
    expect((await failed.call('GET', '/api/characters')).json()).toHaveLength(2);
  });

  it('retire un personnage qui a quitté le compte', async () => {
    const accounts = { 7: [character(1), character(2)] };
    const { login } = await setup(fakeBlizzard(accounts));
    await login('7');
    accounts[7] = [character(2)];
    const { call } = await login('7');
    expect((await call('GET', '/api/characters')).json()).toMatchObject([{ id: 2 }]);
  });

  it('exige une session valide', async () => {
    const { app, login, clock } = await setup();
    expect((await app.inject('/api/me')).statusCode).toBe(401);
    // Refusé avant même de juger le corps envoyé.
    const headers = { origin: WEB };
    const invalid = { method: 'POST', url: '/api/raids', headers, payload: {} } as const;
    expect((await app.inject(invalid)).statusCode).toBe(401);

    const { call } = await login('7');
    clock.now = new Date(clock.now.getTime() + 30 * 86_400_000);
    expect((await call('GET', '/api/me')).statusCode).toBe(401);
  });

  it('ferme la session à la déconnexion', async () => {
    const { login } = await setup();
    const { call } = await login('7');
    expect((await call('POST', '/api/auth/logout')).statusCode).toBe(204);
    expect((await call('GET', '/api/me')).statusCode).toBe(401);
  });

  it("refuse une écriture venant d'une autre origine", async () => {
    const { app } = await setup();
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/logout',
      headers: { origin: 'http://localhost:9999' },
    });
    expect(res.statusCode).toBe(403);
  });
});
