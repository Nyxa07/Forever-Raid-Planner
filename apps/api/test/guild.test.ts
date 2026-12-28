import type { RaidSummary } from '@frp/shared';
import { describe, expect, it } from 'vitest';
import {
  character,
  fakeBlizzard,
  type Player,
  RIVAUX,
  raidInput,
  setup,
  VEILLEURS,
} from './helpers.ts';

const member = { guild: VEILLEURS };
/** Ce que montre un raid réservé aux Veilleurs. */
const reserved = { guildId: 5, guildName: 'Veilleurs' };

/** Raid réservé aux Veilleurs, créé par le compte 1. Le compte 2 en est, le 3 est d'ailleurs. */
async function setupGuildRaid() {
  const accounts = {
    1: [character(1, member)],
    2: [character(2), character(20, member)],
    3: [character(3, { guild: RIVAUX })],
  };
  const blizzard = fakeBlizzard(accounts, { 1: 0, 20: 5, 3: 0 });
  const ctx = await setup(blizzard);
  const [owner, guildmate, outsider] = [
    await ctx.login('1'),
    await ctx.login('2'),
    await ctx.login('3'),
  ];
  const created = await owner.call('POST', '/api/raids', raidInput({ guildId: 5 }));
  const url = `/api/raids/${created.json().id}`;
  const signup = (player: Player, characterId: number) =>
    player.call('PUT', `${url}/signup`, {
      characterId,
      spec: 'warrior-fury',
      attendance: 'present',
    });
  const titles = async (player: Player) =>
    (await player.call('GET', '/api/raids')).json().map((r: RaidSummary) => r.title);
  return { ...ctx, accounts, blizzard, owner, guildmate, outsider, created, url, signup, titles };
}

describe('raid de guilde', () => {
  it('se montre à la guilde, même sans le lien, et se refuse aux autres', async () => {
    const { created, guildmate, outsider, signup, titles, url } = await setupGuildRaid();
    expect(created.json()).toMatchObject(reserved);

    expect(await titles(guildmate)).toEqual(['Hyjal du mercredi']);
    expect((await guildmate.call('GET', url)).statusCode).toBe(200);
    // Un personnage hors guilde du même joueur convient.
    expect((await signup(guildmate, 2)).statusCode).toBe(200);

    expect(await titles(outsider)).toEqual([]);
    for (const res of [
      await outsider.call('GET', url),
      await signup(outsider, 3),
      await outsider.call('PATCH', url, { guildId: null }),
    ]) {
      expect(res.statusCode).toBe(403);
      expect(res.json()).toEqual({
        code: 'guild_only',
        message: 'Ce raid est réservé à la guilde « Veilleurs »',
      });
    }
  });

  it("reste listé jusqu'au mardi pour qui n'y a pas répondu", async () => {
    const { clock, guildmate, outsider, owner, titles } = await setupGuildRaid();
    // Mardi 19 janvier à 23 h 59, heure de Paris, puis mercredi à minuit.
    clock.now = new Date('2027-01-19T22:59:00Z');
    expect(await titles(guildmate)).toEqual(['Hyjal du mercredi']);
    expect(await titles(outsider)).toEqual([]);
    clock.now = new Date('2027-01-19T23:00:00Z');
    expect(await titles(guildmate)).toEqual([]);
    expect(await titles(owner)).toEqual(['Hyjal du mercredi']);
  });

  it("suit l'arrivée et le départ d'un membre, mais une panne n'exclut personne", async () => {
    const { accounts, login, titles } = await setupGuildRaid();
    accounts[3] = [character(3, member)];
    expect(await titles(await login('3'))).toHaveLength(1);
    // Guilde illisible ce jour-là : la dernière connue reste.
    accounts[3] = [character(3)];
    expect(await titles(await login('3'))).toHaveLength(1);
    accounts[3] = [character(3, { guild: null })];
    expect(await titles(await login('3'))).toEqual([]);
  });

  it("garde l'accès aux inscrits quand un raid ouvert devient réservé", async () => {
    const { outsider, owner, signup, titles, url } = await setupGuildRaid();
    await owner.call('PATCH', url, { guildId: null });
    expect((await signup(outsider, 3)).statusCode).toBe(200);
    expect((await owner.call('PATCH', url, { guildId: 5 })).json()).toMatchObject(reserved);

    expect((await outsider.call('GET', url)).statusCode).toBe(200);
    expect(await titles(outsider)).toHaveLength(1);
    const withdrawn = await outsider.call('DELETE', `${url}/signup`);
    expect(withdrawn.statusCode).toBe(204);
    expect((await outsider.call('GET', url)).json().code).toBe('guild_only');
  });

  it("ne se réserve qu'à une guilde dont on fait partie", async () => {
    const { outsider, owner, url } = await setupGuildRaid();
    for (const res of [
      await outsider.call('POST', '/api/raids', raidInput({ guildId: 5 })),
      await owner.call('PATCH', url, { guildId: 6 }),
    ]) {
      expect(res.statusCode).toBe(400);
      expect(res.json().code).toBe('unknown_guild');
    }
  });

  it("laisse un gestionnaire d'une autre guilde modifier le raid sans toucher à ce choix", async () => {
    const { outsider, owner, signup, url } = await setupGuildRaid();
    await owner.call('PATCH', url, { guildId: null });
    await signup(outsider, 3);
    const { id } = (await outsider.call('GET', '/api/me')).json();
    await owner.call('PUT', `${url}/managers/${id}`);
    await owner.call('PATCH', url, { guildId: 5 });

    const patched = await outsider.call('PATCH', url, { title: 'Reporté', guildId: 5 });
    expect(patched.json()).toMatchObject({ title: 'Reporté', ...reserved });
  });
});
