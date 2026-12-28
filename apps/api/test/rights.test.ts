import type { GuildDetail, GuildSettings, OwnCharacter, RaidDetail } from '@frp/shared';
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

/** Guilde Veilleurs : GM, officier et simple membre, tous connectés. Le GM est aussi des Rivaux. */
async function setupRights() {
  const accounts = {
    1: [character(1, member), character(10, { guild: RIVAUX })],
    // Son personnage de plus haut niveau n'est pas celui au meilleur rang.
    2: [character(2, { ...member, level: 20 }), character(20, member)],
    3: [character(3, member)],
    4: [character(4)],
  };
  const ranks: Record<number, number> = { 1: 0, 10: 5, 2: 1, 20: 6, 3: 5 };
  const ctx = await setup(fakeBlizzard(accounts, ranks));
  const [master, officer, simple, outsider] = [
    await ctx.login('1'),
    await ctx.login('2'),
    await ctx.login('3'),
    await ctx.login('4'),
  ];
  const create = (player: Player, guildId: number | null = VEILLEURS.id) =>
    player.call('POST', '/api/raids', raidInput({ guildId }));
  const configure = (player: Player, settings: GuildSettings) =>
    player.call('PUT', `/api/guilds/${VEILLEURS.id}/settings`, settings);
  const guild = async (player: Player) =>
    ((await player.call('GET', '/api/guilds')).json() as GuildDetail[]).find(
      ({ id }) => id === VEILLEURS.id,
    );
  /** Guildes pour lesquelles l'app lui propose de créer un raid. */
  const offered = async (player: Player) =>
    ((await player.call('GET', '/api/characters')).json() as OwnCharacter[]).flatMap((c) =>
      c.guild?.canCreateRaids ? c.guild.id : [],
    );
  return {
    ...ctx,
    accounts,
    ranks,
    master,
    officer,
    simple,
    outsider,
    create,
    configure,
    guild,
    offered,
  };
}

describe('créer un raid de guilde', () => {
  it('est réservé, par défaut, au GM et au rang juste en dessous', async () => {
    const { create, master, offered, officer, simple } = await setupRights();
    expect((await create(master)).statusCode).toBe(201);
    expect((await create(officer)).statusCode).toBe(201);
    const refused = await create(simple);
    expect(refused.statusCode).toBe(403);
    expect(refused.json()).toEqual({
      code: 'forbidden',
      message: 'Ton rang ne te permet pas de créer un raid pour cette guilde',
    });
    expect(await offered(officer)).toEqual([5, 5]);
    expect(await offered(simple)).toEqual([]);
  });

  it('dépend du rang dans cette guilde, pas dans une autre', async () => {
    const { create, master, offered } = await setupRights();
    expect((await create(master, RIVAUX.id)).statusCode).toBe(403);
    expect(await offered(master)).toEqual([5]);
  });

  it('ne se contourne pas en réservant après coup un raid ouvert à tous', async () => {
    const { create, simple } = await setupRights();
    const open = await create(simple, null);
    expect(open.statusCode).toBe(201);
    const res = await simple.call('PATCH', `/api/raids/${open.json().id}`, { guildId: 5 });
    expect(res.statusCode).toBe(403);
  });

  it("s'ouvre à toute la guilde, même à un membre au rang encore inconnu", async () => {
    const { accounts, configure, create, login, master, ranks, simple } = await setupRights();
    accounts[4] = [character(4, member)];
    const unknown = await login('4');
    delete ranks[4];
    expect((await create(unknown)).statusCode).toBe(403);
    await configure(master, { raidRank: null, settingsRank: 1 });
    expect((await create(unknown)).statusCode).toBe(201);
    expect((await create(simple)).statusCode).toBe(201);
  });
});

describe('configurer une guilde', () => {
  it('revient, par défaut, au GM et au rang juste en dessous', async () => {
    const { configure, guild, master, officer, outsider, simple } = await setupRights();
    const defaults = { raidRank: 1, settingsRank: 1 };
    expect(await guild(simple)).toMatchObject({
      settings: defaults,
      myRank: 5,
      canConfigure: false,
    });
    expect(await guild(officer)).toMatchObject({ myRank: 1, canConfigure: true });

    const wanted = { raidRank: 5, settingsRank: 1 };
    expect((await configure(simple, wanted)).statusCode).toBe(403);
    expect((await configure(outsider, wanted)).statusCode).toBe(404);
    expect((await guild(master))?.settings).toEqual(defaults);
    expect((await configure(officer, wanted)).json()).toEqual(wanted);
    expect((await guild(master))?.settings).toEqual(wanted);
  });

  it('se réserve au GM, sans que personne puisse se retirer ce droit', async () => {
    const { configure, guild, master, officer } = await setupRights();
    const masterOnly = { raidRank: 0, settingsRank: 0 };
    const refused = await configure(officer, masterOnly);
    expect(refused.statusCode).toBe(400);
    expect(refused.json().code).toBe('own_rank');

    expect((await configure(master, masterOnly)).statusCode).toBe(200);
    expect((await guild(officer))?.canConfigure).toBe(false);
    expect((await configure(officer, masterOnly)).statusCode).toBe(403);
    expect((await configure(master, { raidRank: 1, settingsRank: 1 })).statusCode).toBe(200);
  });

  it("refuse un rang qui n'existe pas en jeu", async () => {
    const { configure, master } = await setupRights();
    for (const settingsRank of [-1, 10, null]) {
      const res = await master.call('PUT', '/api/guilds/5/settings', { raidRank: 1, settingsRank });
      expect(res.statusCode).toBe(400);
    }
    expect((await configure(master, { raidRank: 9, settingsRank: 9 })).statusCode).toBe(200);
  });
});

describe('raid dont le créateur a perdu ses droits', () => {
  /** L'officier crée un raid, puis devient simple membre. */
  async function setupDemoted() {
    const ctx = await setupRights();
    const { id }: RaidDetail = (await ctx.create(ctx.officer)).json();
    const url = `/api/raids/${id}`;
    ctx.ranks[2] = 6;
    const demoted = await ctx.login('2');
    const read = async (player: Player): Promise<RaidDetail> =>
      (await player.call('GET', url)).json();
    const takeOver = (player: Player) => player.call('PUT', `${url}/owner`);
    return { ...ctx, url, demoted, read, takeOver };
  }

  it('reste géré par lui, sans lui permettre d’en créer un autre', async () => {
    const { create, demoted, read, url } = await setupDemoted();
    expect((await create(demoted)).statusCode).toBe(403);
    const patched = await demoted.call('PATCH', url, { title: 'Maintenu', guildId: 5 });
    expect(patched.json()).toMatchObject({ title: 'Maintenu', guildId: 5 });
    expect(await read(demoted)).toMatchObject({ isOwner: true, canTakeOver: false });
  });

  it('se reprend par qui configure la guilde, qui peut alors retirer l’ancien', async () => {
    const { demoted, master, read, simple, takeOver } = await setupDemoted();
    // Tant qu'il ne l'a pas repris, le GM voit le raid comme un membre.
    expect(await read(master)).toMatchObject({ isManager: false, canTakeOver: true, roster: null });
    expect(await read(simple)).toMatchObject({ canTakeOver: false });
    expect((await takeOver(simple)).statusCode).toBe(403);

    const taken = await takeOver(master);
    expect(taken.json()).toMatchObject({
      isOwner: true,
      canTakeOver: false,
      managers: [
        { name: 'Joueur1', isOwner: true },
        { name: 'Joueur2', isOwner: false },
      ],
    });
    // Le redemander ne change rien.
    expect((await takeOver(master)).json().managers).toHaveLength(2);

    const former = (await demoted.call('GET', '/api/me')).json().id;
    const { id } = await read(master);
    await master.call('DELETE', `/api/raids/${id}/managers/${former}`);
    expect(await read(demoted)).toMatchObject({ isManager: false });
  });

  it('se reprend aussi par un gestionnaire, sans le compter deux fois', async () => {
    const { demoted, master, takeOver, url } = await setupDemoted();
    await master.call('PUT', `${url}/signup`, {
      characterId: 1,
      spec: 'warrior-fury',
      attendance: 'present',
    });
    const { id } = (await master.call('GET', '/api/me')).json();
    await demoted.call('PUT', `${url}/managers/${id}`);
    expect((await takeOver(master)).json().managers).toMatchObject([
      { name: 'Joueur1', isOwner: true },
      { name: 'Joueur2', isOwner: false },
    ]);
  });

  it('ne se détourne pas vers une autre guilde par un gestionnaire qui la configure', async () => {
    const { accounts, demoted, login, ranks, read, takeOver, url } = await setupDemoted();
    // Simple membre des Veilleurs, mais GM des Rivaux.
    accounts[3] = [character(3, member), character(30, { guild: RIVAUX })];
    ranks[30] = 0;
    const rival = await login('3');
    await rival.call('PUT', `${url}/signup`, {
      characterId: 3,
      spec: 'warrior-fury',
      attendance: 'present',
    });
    const { id } = (await rival.call('GET', '/api/me')).json();
    await demoted.call('PUT', `${url}/managers/${id}`);

    for (const guildId of [RIVAUX.id, null]) {
      expect((await rival.call('PATCH', url, { guildId })).statusCode).toBe(403);
    }
    expect((await takeOver(rival)).statusCode).toBe(403);
    expect(await read(demoted)).toMatchObject({ isOwner: true, guildId: VEILLEURS.id });
  });

  it('ne se reprend pas s’il n’est réservé à aucune guilde', async () => {
    const { create, master, simple } = await setupRights();
    const { id } = (await create(simple, null)).json();
    expect((await master.call('GET', `/api/raids/${id}`)).json().canTakeOver).toBe(false);
    expect((await master.call('PUT', `/api/raids/${id}/owner`)).statusCode).toBe(403);
  });
});
