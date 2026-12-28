import type { RaidSummary } from '@frp/shared';
import { describe, expect, it } from 'vitest';
import { fillGroups, raidInput, setup, setupRaid } from './helpers.ts';

describe('raids', () => {
  it('crée un raid que toute personne connectée peut lire avec son lien', async () => {
    const { app, login } = await setup();
    const owner = await login('1');
    const res = await owner.call('POST', '/api/raids', raidInput({ title: '  Hyjal  ' }));
    expect(res.statusCode).toBe(201);
    const raid = res.json();
    expect(raid.id).toMatch(/^[\w-]{16,}$/);
    expect(raid).toMatchObject({
      title: 'Hyjal',
      instance: 'hyjal-summit',
      startsAt: '2027-01-13T19:30:00.000Z',
      raidSize: 20,
      description: '',
      status: 'open',
      signupsOpen: true,
      isOwner: true,
      isManager: true,
      managers: [{ name: 'Joueur1', isOwner: true }],
      presentByRole: { tank: 0, healer: 0, melee: 0, ranged: 0 },
      myAttendance: null,
      signups: [],
      rosterPublished: false,
      roster: { groups: fillGroups(), bench: [], version: 0 },
    });

    const url = `/api/raids/${raid.id}`;
    const visitor = await login('2');
    expect((await visitor.call('GET', url)).json()).toMatchObject({
      title: 'Hyjal',
      isOwner: false,
      isManager: false,
      roster: null,
    });
    expect((await app.inject(url)).statusCode).toBe(401);
    const unknown = await owner.call('GET', '/api/raids/inconnu');
    expect(unknown.statusCode).toBe(404);
    expect(unknown.json().code).toBe('not_found');
  });

  it('refuse un raid créé dans le passé', async () => {
    const { login } = await setup();
    const { call } = await login('1');
    const res = await call(
      'POST',
      '/api/raids',
      raidInput({ startsAt: '2027-01-10T11:59:00.000Z' }),
    );
    expect(res.statusCode).toBe(400);
    expect(res.json().code).toBe('past_date');
  });

  it('laisse un gestionnaire modifier le raid, sans le déplacer dans le passé', async () => {
    const { clock, login, owner, url } = await setupRaid();
    const patched = await owner.call('PATCH', url, { title: 'Reporté', raidSize: 25 });
    expect(patched.json()).toMatchObject({
      title: 'Reporté',
      raidSize: 25,
      startsAt: '2027-01-13T19:30:00.000Z',
    });
    expect((await owner.call('PATCH', url, {})).statusCode).toBe(200);

    // Un champ absent du PATCH garde sa valeur.
    await owner.call('PATCH', url, { description: 'Potions' });
    const closed = await owner.call('PATCH', url, { status: 'closed' });
    expect(closed.json()).toMatchObject({ status: 'closed', description: 'Potions' });
    await owner.call('PATCH', url, { status: 'open' });

    const past = await owner.call('PATCH', url, { startsAt: '2027-01-09T19:30:00.000Z' });
    expect(past.statusCode).toBe(400);
    expect(past.json().code).toBe('past_date');

    const visitor = await login('2');
    const refused = await visitor.call('PATCH', url, { title: 'Piraté' });
    expect(refused.statusCode).toBe(403);
    expect(refused.json().code).toBe('forbidden');

    // Un formulaire complet renvoie la date d'origine : corriger un raid passé reste possible.
    clock.now = new Date('2027-01-14T12:00:00Z');
    const same = { startsAt: '2027-01-13T19:30:00.000Z', description: 'Compte rendu' };
    expect((await owner.call('PATCH', url, same)).json()).toMatchObject(same);
  });

  it("liste les raids gérés ou rejoints, à venir d'abord, puis passés depuis moins de 30 jours", async () => {
    const { clock, join, login, owner } = await setupRaid();
    const player = await join(2, { spec: 'warrior-protection' });
    await join(3, { attendance: 'maybe' });
    for (const [title, startsAt] of [
      ['Passé', '2027-01-20T20:00:00.000Z'],
      ['Récent', '2027-02-10T20:00:00.000Z'],
      ['Lointain', '2027-03-20T20:00:00.000Z'],
      ['Proche', '2027-02-14T20:00:00.000Z'],
    ]) {
      await owner.call('POST', '/api/raids', raidInput({ title, startsAt }));
    }

    expect((await player.call('GET', '/api/raids')).json()).toEqual([
      {
        id: expect.any(String),
        title: 'Hyjal du mercredi',
        instance: 'hyjal-summit',
        startsAt: '2027-01-13T19:30:00.000Z',
        raidSize: 20,
        status: 'open',
        signupsOpen: true,
        presentByRole: { tank: 1, healer: 0, melee: 0, ranged: 0 },
        isManager: false,
        myAttendance: 'present',
      },
    ]);

    // Un mois plus tard, le raid du 13 janvier a plus de 30 jours et les sessions ont expiré.
    clock.now = new Date('2027-02-13T00:00:00Z');
    const titles = async (account: string) =>
      (await (await login(account)).call('GET', '/api/raids'))
        .json()
        .map((r: RaidSummary) => r.title);
    expect(await titles('1')).toEqual(['Proche', 'Lointain', 'Récent', 'Passé']);
    expect(await titles('2')).toEqual([]);
  });
});
