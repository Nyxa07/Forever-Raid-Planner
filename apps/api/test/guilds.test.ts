import type { GuildDetail } from '@frp/shared';
import { describe, expect, it, vi } from 'vitest';
import type { BlizzardCharacter } from '../src/blizzard/client.ts';
import { runMaintenance } from '../src/maintenance.ts';
import {
  character,
  fakeBlizzard,
  type Player,
  RIVAUX,
  setup,
  sheet,
  toGuildMember,
  VEILLEURS,
} from './helpers.ts';

const inGuild = { guild: VEILLEURS };

/**
 * Guilde Veilleurs : le compte 1 a le personnage 1, le compte 2 le personnage 2 ; 10 et 11 n'utilisent
 * pas l'app ; 12 est trop jeune pour avoir une fiche. Le compte 3 est d'une autre guilde.
 */
async function setupGuild() {
  /** Tous les personnages du jeu. */
  const world = new Map<number, BlizzardCharacter>(
    [
      character(1, inGuild),
      character(2, inGuild),
      character(3, { guild: RIVAUX }),
      character(10, { ...inGuild, name: 'Zoé', level: 60 }),
      character(11, { ...inGuild, level: 42 }),
      character(12, { ...inGuild, level: 5 }),
    ].map((c) => [c.id, { ...c, lastPlayedAt: new Date('2027-01-09T20:00:00Z') }]),
  );
  const get = (id: number) => world.get(id) as BlizzardCharacter;
  const accounts = { 1: [get(1)], 2: [get(2)], 3: [get(3)] };
  const blizzard = fakeBlizzard(accounts);
  const calls: string[] = [];
  /** Membres selon la liste de Blizzard, datée de maintenant sauf si `asOf` est donné. */
  const roster: {
    ids: number[];
    /** Simple membre, au rang 5, sauf ceux-ci. */
    ranks: Record<number, number>;
    complete: boolean;
    asOf?: Date;
  } = {
    ids: [1, 2, 10, 11, 12],
    ranks: { 1: 0 },
    complete: true,
  };
  blizzard.guildMembers = async (slug) => {
    calls.push(`guilde ${slug}`);
    if (slug !== 'veilleurs') return null;
    const members = roster.ids.map((id) => toGuildMember(get(id), roster.ranks[id] ?? 5));
    return { members, complete: roster.complete, asOf: roster.asOf ?? ctx.clock.now };
  };
  blizzard.character = async (slug) => {
    calls.push(`fiche ${slug}`);
    const found = [...world.values()].find((c) => c.slug === slug);
    return found && found.level >= 10 ? found : null;
  };
  blizzard.sheet = async (slug) => {
    calls.push(`détail ${slug}`);
    return sheet(['HEAD:60'], {
      specializations: [
        { isActive: false, trees: [{ id: 161, name: 'Armes', points: 51 }] },
        { isActive: true, trees: [{ id: 164, name: 'Fureur', points: 51 }] },
      ],
      professions: [
        { name: 'Forge', level: 300, maxLevel: 300, isPrimary: true },
        { name: 'Pêche', level: 10, maxLevel: 75, isPrimary: false },
      ],
    });
  };
  blizzard.item = async (id) => {
    calls.push(`objet ${id}`);
    return { level: 63, iconUrl: 'https://render.test/i.jpg' };
  };
  const ctx = await setup(blizzard);

  const errors: unknown[] = [];
  const maintain = () =>
    runMaintenance({
      db: ctx.db,
      blizzard,
      fetchItemLevels: async () => new Map(),
      now: () => ctx.clock.now,
      onError: (err) => errors.push(err),
    });
  const daysLater = (days: number) => {
    ctx.clock.now = new Date(ctx.clock.now.getTime() + days * 86_400_000);
  };
  const guildsOf = async (player: Player): Promise<GuildDetail[]> =>
    (await player.call('GET', '/api/guilds')).json();
  const memberIds = async (player: Player) =>
    (await guildsOf(player)).flatMap((g) => g.members.map((m) => m.id));
  /** Se connecte, puis attend que la guilde découverte soit entièrement lue. */
  const loginAndSync = async (account: string) => {
    const player = await ctx.login(account);
    await vi.waitFor(async () => {
      const [guild] = await guildsOf(player);
      expect(guild?.syncing).toBe(false);
      expect(guild?.members.length).toBeGreaterThan(1);
    });
    return player;
  };
  return {
    ...ctx,
    accounts,
    blizzard,
    calls,
    daysLater,
    errors,
    get,
    guildsOf,
    loginAndSync,
    maintain,
    memberIds,
    roster,
    world,
  };
}

describe('page de guilde', () => {
  it("montre tous les membres dès la première connexion, même ceux qui n'utilisent pas l'app", async () => {
    const { calls, guildsOf, loginAndSync } = await setupGuild();
    const player = await loginAndSync('1');
    calls.length = 0;
    const [guild] = await guildsOf(player);
    expect(calls).toEqual([]);
    expect(guild).toMatchObject({ id: 5, name: 'Veilleurs', myRank: 0 });
    expect(guild?.members.map((m) => m.rank)).toEqual([0, 5, 5, 5, 5]);
    expect(guild?.members.map((m) => [m.fullName, m.level, m.usesApp])).toEqual([
      ['Perso1 Test', 60, true],
      ['Perso2 Test', 60, false],
      ['Zoé Test', 60, false],
      ['Perso11 Test', 42, false],
      ['Perso12 Test', 5, false],
    ]);
    expect(guild?.members[2]).toMatchObject({
      raceName: 'Orc',
      rulesetName: 'Normal',
      sheet: {
        gear: { averageItemLevel: 63, knownItemLevels: 1, countedItems: 1 },
        specialization: 'Fureur',
        professions: ['Forge'],
      },
    });
    // Trop jeune pour avoir une fiche, mais bien dans la guilde.
    expect(guild?.members[4]).toMatchObject({ className: 'Guerrier', sheet: null });
  });

  it("ne montre à chacun que ses guildes, et ouvre la fiche d'un membre sans l'app", async () => {
    const { guildsOf, login, loginAndSync } = await setupGuild();
    const player = await loginAndSync('1');
    const rival = await login('3');
    expect((await guildsOf(rival)).map((g) => g.name)).toEqual(['Rivaux']);
    expect((await player.call('GET', '/api/characters/10/sheet')).statusCode).toBe(200);
    expect((await rival.call('GET', '/api/characters/10/sheet')).statusCode).toBe(404);
  });

  it('reconnaît un membre déjà listé quand il se connecte à son tour', async () => {
    const { guildsOf, login, loginAndSync } = await setupGuild();
    const player = await loginAndSync('1');
    await login('2');
    const [guild] = await guildsOf(player);
    expect(guild?.members.find((m) => m.id === 2)?.usesApp).toBe(true);
    expect(guild?.members).toHaveLength(5);
  });
});

describe('lecture quotidienne', () => {
  it('ne relit le détail que des membres qui ont rejoué', async () => {
    const { calls, daysLater, errors, get, loginAndSync, maintain, world } = await setupGuild();
    await loginAndSync('1');
    daysLater(1);
    world.set(11, { ...get(11), level: 43, lastPlayedAt: new Date('2027-01-11T01:00:00Z') });
    calls.length = 0;
    await maintain();
    expect(calls).toEqual([
      'guilde veilleurs',
      'fiche perso1-test',
      'fiche perso2-test',
      'fiche perso10-test',
      'fiche perso11-test',
      'détail perso11-test',
    ]);
    // Redémarrer l'app juste après ne relit rien.
    calls.length = 0;
    await maintain();
    expect(calls).toEqual([]);
    expect(errors).toEqual([]);
  });

  it('suit les arrivées et les départs', async () => {
    const { daysLater, get, loginAndSync, login, maintain, memberIds, roster, world } =
      await setupGuild();
    const player = await loginAndSync('1');
    const leaver = await login('2');
    world.set(13, { ...character(13, inGuild), lastPlayedAt: null });
    world.set(2, { ...get(2), guild: null });
    roster.ids = [1, 11, 12, 13];
    daysLater(1);
    await maintain();
    expect(await memberIds(player)).toEqual([1, 13, 11, 12]);
    // Parti lui aussi, mais son joueur utilise l'app : son personnage reste, sans guilde.
    expect(await memberIds(leaver)).toEqual([]);
    expect((await leaver.call('GET', '/api/characters')).json()).toMatchObject([
      { id: 2, guild: null },
    ]);
  });

  it('retire un exclu qui ne rejoue pas, dont la fiche dit encore la guilde', async () => {
    const { daysLater, login, loginAndSync, maintain, memberIds, roster } = await setupGuild();
    await loginAndSync('1');
    const excluded = await login('2');
    expect((await excluded.call('GET', '/api/characters/10/sheet')).statusCode).toBe(200);
    roster.ids = [1, 10, 11, 12];
    daysLater(1);
    await maintain();
    expect(await memberIds(excluded)).toEqual([]);
    expect((await excluded.call('GET', '/api/characters/10/sheet')).statusCode).toBe(404);
    // Se reconnecter à l'app relit sa fiche, toujours figée : elle ne lui rend pas l'accès.
    expect(await memberIds(await login('2'))).toEqual([]);
  });

  it("garde une recrue dont la fiche ne dit pas encore la guilde, même en l'ouvrant", async () => {
    const { daysLater, get, loginAndSync, maintain, memberIds, world } = await setupGuild();
    world.set(10, { ...get(10), guild: null });
    const player = await loginAndSync('1');
    daysLater(1);
    await maintain();
    expect((await player.call('GET', '/api/characters/10/sheet')).statusCode).toBe(200);
    expect(await memberIds(player)).toContain(10);
  });

  it('croit la fiche de celui qui a joué après la date de la liste', async () => {
    const { daysLater, get, login, loginAndSync, maintain, memberIds, roster, world } =
      await setupGuild();
    const player = await loginAndSync('1');
    const mover = await login('2');
    daysLater(1);
    // Passé chez les Rivaux, puis déconnecté du jeu : la liste des Veilleurs le compte encore.
    roster.asOf = new Date('2027-01-11T01:00:00Z');
    world.set(2, { ...get(2), guild: RIVAUX, lastPlayedAt: new Date('2027-01-11T02:00:00Z') });
    await maintain();
    expect(await memberIds(player)).not.toContain(2);
    expect((await mover.call('GET', '/api/characters')).json()).toMatchObject([
      { guild: { name: 'Rivaux' } },
    ]);
  });

  it("suit les changements de rang, même d'un joueur qui a joué après la date de la liste", async () => {
    const { daysLater, guildsOf, login, loginAndSync, maintain, roster } = await setupGuild();
    const player = await loginAndSync('1');
    const rank = async () => (await guildsOf(player))[0]?.myRank;
    // La fiche du joueur date du 9 à 20 h.
    roster.asOf = new Date('2027-01-09T19:00:00Z');
    roster.ranks = { 1: 1 };
    daysLater(1);
    await maintain();
    expect(await rank()).toBe(1);
    // Se reconnecter suffit, sans attendre la lecture du lendemain.
    roster.ranks = { 1: 4 };
    await login('1');
    expect(await rank()).toBe(4);
  });

  it('oublie le rang de qui change de guilde', async () => {
    const { accounts, get, guildsOf, login, loginAndSync, world } = await setupGuild();
    await loginAndSync('1');
    // La liste des Rivaux est illisible : son rang y est inconnu.
    world.set(1, { ...get(1), guild: RIVAUX, lastPlayedAt: new Date('2027-01-10T20:00:00Z') });
    accounts[1] = [get(1)];
    expect(await guildsOf(await login('1'))).toMatchObject([
      { name: 'Rivaux', myRank: null, canConfigure: false },
    ]);
  });

  it('reprend au démarrage une première lecture interrompue par une panne', async () => {
    const { blizzard, errors, guildsOf, login, maintain } = await setupGuild();
    const { character: readProfile } = blizzard;
    blizzard.character = async () => Promise.reject(new Error('panne'));
    const player = await login('1');
    await vi.waitFor(async () => expect((await guildsOf(player))[0]?.syncing).toBe(false));
    const sheets = async () =>
      (await guildsOf(player)).flatMap((g) => g.members).filter((m) => m.sheet);
    expect(await sheets()).toEqual([]);

    blizzard.character = readProfile;
    await maintain();
    expect(await sheets()).toHaveLength(4);
    expect(errors).toEqual([]);
  });

  it("n'exclut personne sur une liste partielle, ni pendant une panne", async () => {
    const { blizzard, daysLater, errors, loginAndSync, maintain, memberIds, roster } =
      await setupGuild();
    const player = await loginAndSync('1');
    roster.ids = [1];
    roster.complete = false;
    daysLater(1);
    await maintain();
    expect(await memberIds(player)).toHaveLength(5);

    blizzard.guildMembers = async () => null;
    daysLater(1);
    await maintain();
    expect(await memberIds(player)).toHaveLength(5);
    expect(errors).toHaveLength(1);
  });

  it("garde les réglages d'une guilde perdue de vue, puis retrouvée", async () => {
    const { accounts, daysLater, db, get, guildsOf, login, loginAndSync, maintain, world } =
      await setupGuild();
    const player = await loginAndSync('1');
    const settings = { raidRank: null, settingsRank: 0 };
    await player.call('PUT', '/api/guilds/5/settings', settings);
    const move = async (guild: typeof VEILLEURS | null, lastPlayedAt: string) => {
      world.set(1, { ...get(1), guild, lastPlayedAt: new Date(lastPlayedAt) });
      accounts[1] = [get(1)];
      return login('1');
    };
    await move(null, '2027-01-10T20:00:00Z');
    daysLater(1);
    await maintain();
    expect(await db.query.guilds.findMany()).toEqual([]);

    const back = await move(VEILLEURS, '2027-01-11T20:00:00Z');
    expect(await guildsOf(back)).toMatchObject([{ id: 5, settings, myRank: 0 }]);
  });

  it("efface les membres d'une guilde que plus personne ne suit", async () => {
    const { accounts, daysLater, db, login, loginAndSync, maintain, world, get } =
      await setupGuild();
    await loginAndSync('1');
    world.set(1, { ...get(1), guild: null, lastPlayedAt: new Date('2027-01-10T20:00:00Z') });
    accounts[1] = [get(1)];
    await login('1');
    daysLater(1);
    await maintain();
    expect((await db.query.characters.findMany()).map((c) => c.id)).toEqual([1]);
    expect(await db.query.guilds.findMany()).toEqual([]);
    expect((await db.query.sheets.findMany()).map((s) => s.characterId)).toEqual([1]);
  });
});
