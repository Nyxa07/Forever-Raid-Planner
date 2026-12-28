import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { characters } from '../src/db/schema.ts';
import { setupRaid } from './helpers.ts';

describe('inscriptions', () => {
  it("crée puis remplace l'unique inscription d'un joueur, visible par tous", async () => {
    const { clock, join, login, read, signup } = await setupRaid();
    const player = await join(2, { spec: 'warrior-arms', comment: '  En retard  ' });
    const visitor = await login('3');
    expect(await read(visitor)).toMatchObject({
      myAttendance: null,
      presentByRole: { tank: 0, healer: 0, melee: 1, ranged: 0 },
      signups: [
        {
          id: player.signupId,
          userId: player.userId,
          playerName: 'Joueur2',
          character: { id: 2, fullName: 'Perso2 Test', level: 60 },
          spec: 'warrior-arms',
          role: 'melee',
          attendance: 'present',
          comment: 'En retard',
          updatedAt: '2027-01-10T12:00:00.000Z',
        },
      ],
    });

    clock.now = new Date('2027-01-10T13:00:00Z');
    const replaced = await signup(player, 2, {
      spec: 'warrior-protection',
      attendance: 'maybe',
    });
    expect(replaced.json()).toMatchObject({
      myAttendance: 'maybe',
      presentByRole: { tank: 0, healer: 0, melee: 0, ranged: 0 },
    });
    expect(replaced.json().signups).toMatchObject([
      {
        id: player.signupId,
        spec: 'warrior-protection',
        role: 'tank',
        attendance: 'maybe',
        comment: '',
        updatedAt: '2027-01-10T13:00:00.000Z',
      },
    ]);
  });

  it("retire l'inscription du joueur, sans erreur s'il n'en a plus", async () => {
    const { join, url } = await setupRaid();
    const player = await join(2);
    for (const _ of ['premier', 'second']) {
      const res = await player.call('DELETE', `${url}/signup`);
      expect(res.statusCode).toBe(200);
      expect(res.json()).toMatchObject({ myAttendance: null, signups: [] });
    }
  });

  it("refuse le personnage d'un autre joueur", async () => {
    const { login, signup } = await setupRaid();
    await login('3');
    const res = await signup(await login('2'), 3);
    expect(res.statusCode).toBe(400);
    expect(res.json().code).toBe('unknown_character');
  });

  it("refuse une spécialisation d'une autre classe", async () => {
    const { login, read, signup } = await setupRaid();
    const player = await login('2');
    const res = await signup(player, 2, { spec: 'mage-frost' });
    expect(res.statusCode).toBe(400);
    expect(res.json().code).toBe('invalid_spec');
    expect((await read(player)).signups).toEqual([]);
  });

  it("garde l'inscription quand les données Blizzard du personnage sont purgées", async () => {
    const { db, join, owner, read } = await setupRaid();
    await join(2);
    db.delete(characters).where(eq(characters.id, 2)).run();
    expect((await read(owner)).signups).toMatchObject([{ playerName: 'Joueur2', character: null }]);
  });

  it.each(['closed', 'cancelled', 'passé'])('ferme les inscriptions (%s)', async (reason) => {
    const { clock, join, owner, read, signup, url } = await setupRaid();
    const player = await join(2);
    if (reason === 'passé') clock.now = new Date('2027-01-13T19:30:00Z');
    else await owner.call('PATCH', url, { status: reason });

    const attempts = [
      await signup(owner, 1),
      await signup(player, 2, { attendance: 'absent' }),
      await player.call('DELETE', `${url}/signup`),
    ];
    for (const res of attempts) {
      expect(res.statusCode).toBe(409);
      expect(res.json().code).toBe('signups_closed');
    }
    expect(await read(player)).toMatchObject({ signupsOpen: false, myAttendance: 'present' });
    const [listed] = (await player.call('GET', '/api/raids')).json();
    expect(listed).toMatchObject({ signupsOpen: false });
  });

  it('rouvre les inscriptions quand le raid est rouvert ou reporté', async () => {
    const { clock, login, owner, signup, url } = await setupRaid();
    const player = await login('2');
    await owner.call('PATCH', url, { status: 'closed' });
    await owner.call('PATCH', url, { status: 'open' });
    expect((await signup(player, 2)).statusCode).toBe(200);

    clock.now = new Date('2027-01-14T00:00:00Z');
    await owner.call('PATCH', url, { startsAt: '2027-01-20T19:30:00.000Z' });
    expect((await signup(player, 2)).json().signupsOpen).toBe(true);
  });
});
