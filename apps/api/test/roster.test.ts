import type { Roster } from '@frp/shared';
import { describe, expect, it } from 'vitest';
import { fillGroups, raidInput, setupRaid } from './helpers.ts';

/** Un raid et trois inscrits, avec de quoi enregistrer la répartition. */
async function setupRoster() {
  const ctx = await setupRaid();
  const [a, b, c] = [await ctx.join(2), await ctx.join(3), await ctx.join(4)];
  /** Les groupes omis sont laissés vides. */
  const save = ({ groups, bench = [] }: Partial<Roster>, version: number, player = ctx.owner) =>
    player.call('PUT', `${ctx.url}/roster`, { groups: fillGroups(groups), bench, version });
  const publish = (published: boolean, player = ctx.owner) =>
    player.call('PUT', `${ctx.url}/publication`, { published });
  return { ...ctx, a, b, c, save, publish };
}

describe('groupes', () => {
  it("remplace toute la répartition en conservant l'ordre", async () => {
    const { a, b, c, owner, read, save } = await setupRoster();
    const first = {
      groups: fillGroups([
        { name: 'Zoulou', signupIds: [c.signupId, a.signupId] },
        { name: 'Alpha', signupIds: [] },
      ]),
      bench: [b.signupId],
    };
    expect((await save(first, 0)).json().roster).toEqual({ ...first, version: 1 });

    const second = {
      groups: fillGroups([{ name: 'Alpha', signupIds: [b.signupId] }]),
      bench: [c.signupId, a.signupId],
    };
    expect((await save(second, 1)).statusCode).toBe(200);
    expect((await read(owner)).roster).toEqual({ ...second, version: 2 });
  });

  it('refuse un inscrit inconnu, en double ou absent sans toucher aux groupes en place', async () => {
    const { a, b, c, owner, read, save, signup } = await setupRoster();
    const kept = { groups: fillGroups([{ name: 'G1', signupIds: [a.signupId] }]), bench: [] };
    await save(kept, 0);
    await signup(c, 4, { attendance: 'absent' });

    const other = (await owner.call('POST', '/api/raids', raidInput())).json();
    const elsewhere = await owner.call('PUT', `/api/raids/${other.id}/signup`, {
      characterId: 1,
      spec: 'warrior-fury',
      attendance: 'present',
    });

    const invalid: Partial<Roster>[] = [
      { bench: [9999] },
      { bench: [elsewhere.json().signups[0].id] },
      { groups: [{ name: 'G1', signupIds: [b.signupId, b.signupId] }] },
      { groups: [{ name: 'G1', signupIds: [b.signupId] }], bench: [b.signupId] },
      { bench: [c.signupId] },
    ];
    for (const roster of invalid) {
      const res = await save(roster, 1);
      expect(res.statusCode).toBe(400);
      expect(res.json().code).toBe('invalid_roster');
    }
    expect((await read(owner)).roster).toEqual({ ...kept, version: 1 });
  });

  it('refuse un nombre de groupes qui ne remplit pas le raid', async () => {
    const { owner, read, url } = await setupRoster();
    for (const groups of [[], fillGroups([], 15), fillGroups([], 25)]) {
      const res = await owner.call('PUT', `${url}/roster`, { groups, bench: [], version: 0 });
      expect(res.statusCode).toBe(400);
      expect(res.json().code).toBe('invalid_roster');
    }
    expect((await read(owner)).roster).toEqual({ groups: fillGroups(), bench: [], version: 0 });
  });

  it('suit la taille du raid, et remet à placer les joueurs des groupes retirés', async () => {
    const { a, b, c, owner, save, url } = await setupRoster();
    const resize = async (raidSize: number) =>
      (await owner.call('PATCH', url, { raidSize })).json().roster;
    const [first, second, third] = [
      { name: 'Tanks', signupIds: [a.signupId] },
      { name: 'Groupe 2', signupIds: [] },
      { name: 'Groupe 3', signupIds: [b.signupId] },
    ];
    await save({ groups: [first, second, third], bench: [c.signupId] }, 0);

    const smaller = { groups: [first, second], bench: [c.signupId], version: 2 };
    expect(await resize(10)).toEqual(smaller);
    expect((await save({}, 1)).statusCode).toBe(409);
    expect(await resize(20)).toEqual({
      ...smaller,
      groups: fillGroups([first, second]),
      version: 3,
    });
    // Rien ne change pour les groupes : la répartition en cours d'un autre gestionnaire reste valable.
    expect(await resize(19)).toMatchObject({ version: 3 });
  });

  it("refuse d'écraser les changements d'un autre gestionnaire", async () => {
    const { a, b, owner, read, save } = await setupRoster();
    await save({ bench: [a.signupId] }, 0);
    const stale = await save({ bench: [b.signupId] }, 0);
    expect(stale.statusCode).toBe(409);
    expect(stale.json().code).toBe('stale_roster');
    expect((await read(owner)).roster).toEqual({
      groups: fillGroups(),
      bench: [a.signupId],
      version: 1,
    });
  });

  it("libère la place d'un joueur qui passe absent ou se retire", async () => {
    const { a, b, c, owner, read, save, signup, url } = await setupRoster();
    await save({ groups: [{ name: 'G1', signupIds: [a.signupId] }], bench: [b.signupId] }, 0);

    // Ni un joueur encore à placer, ni un simple « peut-être » ne changent la répartition.
    await c.call('DELETE', `${url}/signup`);
    await signup(a, 2, { attendance: 'maybe' });
    expect((await read(owner)).roster?.version).toBe(1);

    await signup(a, 2, { attendance: 'absent' });
    expect((await read(owner)).roster).toEqual({
      groups: fillGroups([{ name: 'G1', signupIds: [] }]),
      bench: [b.signupId],
      version: 2,
    });
    await b.call('DELETE', `${url}/signup`);
    expect((await read(owner)).roster).toEqual({
      groups: fillGroups([{ name: 'G1', signupIds: [] }]),
      bench: [],
      version: 3,
    });
    expect((await save({ bench: [b.signupId] }, 1)).json().code).toBe('stale_roster');

    // De retour, le joueur est à placer : il ne retrouve pas son ancienne place.
    await signup(a, 2);
    expect((await read(owner)).roster).toMatchObject({
      groups: fillGroups([{ name: 'G1', signupIds: [] }]),
      version: 3,
    });
  });

  it('ne montre les groupes aux joueurs que pendant leur publication', async () => {
    const { a, b, owner, publish, read, save } = await setupRoster();
    await save({ bench: [a.signupId] }, 0);
    expect(await read(a)).toMatchObject({ rosterPublished: false, roster: null });

    expect((await publish(true)).json()).toMatchObject({ rosterPublished: true });
    expect((await read(a)).roster).toEqual({
      groups: fillGroups(),
      bench: [a.signupId],
      version: 1,
    });
    await save({ bench: [b.signupId] }, 1);
    expect((await read(a)).roster).toEqual({
      groups: fillGroups(),
      bench: [b.signupId],
      version: 2,
    });

    await publish(false);
    expect(await read(a)).toMatchObject({ rosterPublished: false, roster: null });
    expect((await read(owner)).roster).toMatchObject({ bench: [b.signupId] });
  });

  it('réserve les groupes et leur publication aux gestionnaires', async () => {
    const { a, publish, save } = await setupRoster();
    for (const res of [await save({}, 0, a), await publish(true, a)]) {
      expect(res.statusCode).toBe(403);
      expect(res.json().code).toBe('forbidden');
    }
  });
});
