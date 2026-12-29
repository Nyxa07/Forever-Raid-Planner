import type { CharacterSheet, RaidDetail } from '@frp/shared';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import type { BlizzardSheet } from '../src/blizzard/client.ts';
import { characters, sheets } from '../src/db/schema.ts';
import {
  character,
  fakeBlizzard,
  NO_DETAILS,
  type Player,
  RIVAUX,
  raidInput,
  STATISTICS,
  setup,
  sheet,
  VEILLEURS,
} from './helpers.ts';

const LEVELS: Record<number, number> = { 60: 60, 66: 66, 70: 70, 71: 71, 1: 1 };

/** Les comptes 1 et 2 sont de la même guilde, 3 d'une autre, 4 d'aucune. Chacun a le personnage n. */
async function setupSheets() {
  const guilds = { 1: VEILLEURS, 2: VEILLEURS, 3: RIVAUX, 4: null };
  const blizzard = fakeBlizzard(
    Object.fromEntries(
      Object.entries(guilds).map(([n, guild]) => [n, [character(Number(n), { guild })]]),
    ),
  );
  const ctx = await setup(blizzard);
  const calls: string[] = [];
  /** Ce que Blizzard répond pour tout personnage. */
  const bnet = {
    lastPlayedAt: new Date('2027-01-09T23:00:00Z'),
    sheet: async (): Promise<BlizzardSheet | null> => sheet(['HEAD:60']),
  };
  blizzard.character = async (slug) => {
    calls.push(`fiche ${slug}`);
    const id = Number(slug.match(/\d+/)?.[0]) as keyof typeof guilds;
    return character(id, { guild: guilds[id], lastPlayedAt: bnet.lastPlayedAt });
  };
  blizzard.sheet = async (slug) => {
    calls.push(`détail ${slug}`);
    return bnet.sheet();
  };
  blizzard.item = async (id) => {
    calls.push(`objet ${id}`);
    return { level: LEVELS[id] ?? null, iconUrl: `https://render.test/${id}.jpg` };
  };
  const players = await Promise.all(['1', '2', '3', '4'].map((n) => ctx.login(n)));
  const [me, guildmate, rival, loner] = players as [Player, Player, Player, Player];
  const open = (player: Player, id: number) => player.call('GET', `/api/characters/${id}/sheet`);
  const read = async (player: Player, id: number): Promise<CharacterSheet> =>
    (await open(player, id)).json();
  return { ...ctx, blizzard, bnet, calls, me, guildmate, rival, loner, open, read };
}

describe("fiche d'un personnage", () => {
  it('réunit équipement, spécialisations et métiers', async () => {
    const { bnet, me, read } = await setupSheets();
    const specializations = [
      { isActive: true, trees: [{ id: 163, name: 'Protection', points: 51 }] },
    ];
    const professions = [{ name: 'Forge', level: 300, maxLevel: 300, isPrimary: true }];
    bnet.sheet = async () => sheet(['HEAD:60'], { specializations, professions });
    expect(await read(me, 1)).toMatchObject({
      character: { id: 1, fullName: 'Perso1 Test', guild: { id: 5, name: 'Veilleurs' } },
      equipment: {
        items: [{ slot: 'HEAD', itemLevel: 60, iconUrl: 'https://render.test/60.jpg' }],
      },
      specializations,
      professions,
      lastPlayedAt: '2027-01-09T23:00:00.000Z',
    });
  });

  it('donne les détails de chaque pièce, que la page de guilde ne reçoit pas', async () => {
    const { bnet, me, read } = await setupSheets();
    const worn = sheet(['HEAD:60']);
    const details = { ...NO_DETAILS, stats: [{ text: '+18 Force', isBonus: false }] };
    for (const piece of worn.equipment) piece.details = details;
    bnet.sheet = async () => worn;
    expect((await read(me, 1)).equipment.items[0]?.details).toEqual(details);
    expect((await me.call('GET', '/api/guilds')).body).not.toContain('Force');
  });

  it('donne les statistiques totales, que la page de guilde ne reçoit pas', async () => {
    const { me, read } = await setupSheets();
    expect((await read(me, 1)).statistics).toEqual(STATISTICS);
    expect((await me.call('GET', '/api/guilds')).body).not.toContain('manaRegen');
  });

  it('dit à son joueur, pour s’inscrire, la spécialisation jouée en dernier', async () => {
    const { bnet, me, read } = await setupSheets();
    const mainTree = async () => (await me.call('GET', '/api/characters')).json()[0].mainTreeId;
    expect(await mainTree()).toBeNull();
    const specialization = (id: number, isActive: boolean) => ({
      isActive,
      trees: [{ id, name: '', points: 31 }],
    });
    const specializations = [specialization(26, false), specialization(257, true)];
    bnet.sheet = async () => sheet(['HEAD:60'], { specializations });
    await read(me, 1);
    expect(await mainTree()).toBe(257);
  });

  it('fait la moyenne des niveaux connus, hors chemise, tabard et munitions', async () => {
    const { bnet, me, read } = await setupSheets();
    const worn = sheet(['HEAD:66', 'CHEST:71', 'LEGS:999', 'SHIRT:1', 'TABARD:1', 'AMMO:998']);
    for (const piece of worn.equipment.slice(1, 4)) piece.quality = 'EPIC';
    bnet.sheet = async () => worn;
    expect((await read(me, 1)).equipment).toMatchObject({
      averageItemLevel: 68.5,
      knownItemLevels: 2,
      countedItems: 3,
      epicItems: 2,
    });
  });

  it("n'invente pas de moyenne quand aucun niveau n'est connu", async () => {
    const { bnet, me, read } = await setupSheets();
    bnet.sheet = async () => sheet(['HEAD:999', 'SHIRT:1']);
    expect((await read(me, 1)).equipment).toMatchObject({
      averageItemLevel: null,
      knownItemLevels: 0,
      countedItems: 1,
    });
  });

  it('se montre à son joueur et à sa guilde, à personne d’autre', async () => {
    const { calls, guildmate, loner, me, open, rival } = await setupSheets();
    expect((await open(me, 1)).statusCode).toBe(200);
    expect((await open(guildmate, 1)).statusCode).toBe(200);
    calls.length = 0;
    for (const outsider of [rival, loner]) {
      const res = await open(outsider, 1);
      expect(res.statusCode).toBe(404);
      expect(res.json().code).toBe('not_found');
    }
    expect(calls).toEqual([]);
  });

  it("se montre aussi au gestionnaire d'un raid où le personnage est inscrit", async () => {
    const { guildmate, loner, me, open, rival } = await setupSheets();
    const { id } = (await me.call('POST', '/api/raids', raidInput())).json();
    const url = `/api/raids/${id}`;
    const signUp = (player: Player, characterId: number) =>
      player.call('PUT', `${url}/signup`, {
        characterId,
        spec: 'warrior-fury',
        attendance: 'present',
      });
    await signUp(rival, 3);
    await signUp(loner, 4);
    await signUp(guildmate, 2);

    const visibleTo = async (player: Player) => {
      const raid: RaidDetail = (await player.call('GET', url)).json();
      return raid.signups.filter((s) => s.sheetVisible).map((s) => s.character?.id);
    };
    expect(await visibleTo(me)).toEqual([3, 4, 2]);
    expect(await visibleTo(rival)).toEqual([3]);
    expect(await visibleTo(loner)).toEqual([4]);
    expect((await open(me, 3)).statusCode).toBe(200);
    expect((await open(guildmate, 3)).statusCode).toBe(404);
    // Gérer un autre raid n'y change rien.
    await rival.call('POST', '/api/raids', raidInput());
    expect((await open(rival, 4)).statusCode).toBe(404);
  });
});

describe('requêtes à Blizzard', () => {
  it("n'en fait aucune pendant 15 minutes, puis ne relit le détail que si le joueur a rejoué", async () => {
    const { bnet, calls, clock, guildmate, me, open, read } = await setupSheets();
    await open(me, 1);
    expect(calls).toEqual(['fiche perso1-test', 'détail perso1-test', 'objet 60']);

    calls.length = 0;
    clock.now = new Date('2027-01-10T12:14:59Z');
    await open(guildmate, 1);
    expect(calls).toEqual([]);

    clock.now = new Date('2027-01-10T12:15:00Z');
    await open(me, 1);
    expect(calls).toEqual(['fiche perso1-test']);

    calls.length = 0;
    clock.now = new Date('2027-01-10T13:00:00Z');
    bnet.lastPlayedAt = new Date('2027-01-10T12:45:00Z');
    bnet.sheet = async () => sheet(['HEAD:70']);
    expect((await read(me, 1)).equipment.averageItemLevel).toBe(70);
    expect(calls).toEqual(['fiche perso1-test', 'détail perso1-test', 'objet 70']);
  });

  it('relit toute la fiche quand son joueur actualise, même sans avoir rejoué', async () => {
    const { bnet, calls, clock, login, me, open, read } = await setupSheets();
    await open(me, 1);
    clock.now = new Date('2027-01-10T12:05:00Z');
    bnet.sheet = async () => sheet(['HEAD:70']);

    // « Actualiser depuis Battle.net » reconnecte le joueur. Un autre ne fait relire que les siens.
    await login('2');
    calls.length = 0;
    await open(me, 1);
    expect(calls).toEqual([]);
    const refreshed = await login('1');
    expect((await read(refreshed, 1)).equipment.averageItemLevel).toBe(70);
    expect(calls).toEqual(['fiche perso1-test', 'détail perso1-test', 'objet 70']);

    calls.length = 0;
    clock.now = new Date('2027-01-10T12:06:00Z');
    await open(refreshed, 1);
    expect(calls).toEqual([]);
  });

  it('ne lit qu’une fois une fiche ouverte par plusieurs personnes à la fois', async () => {
    const { calls, guildmate, me, open } = await setupSheets();
    const all = await Promise.all([open(me, 1), open(guildmate, 1), open(me, 1)]);
    expect(all.map((res) => res.statusCode)).toEqual([200, 200, 200]);
    expect(calls.filter((call) => call.startsWith('fiche'))).toHaveLength(1);
  });

  it('ne demande un objet qu’une fois pour tous, et redemande un objet incomplet après 7 jours', async () => {
    const { bnet, calls, clock, me, open, read } = await setupSheets();
    bnet.sheet = async () => sheet(['HEAD:60', 'LEGS:999', 'FINGER_1:70', 'FINGER_2:70']);
    const itemsAsked = () => calls.splice(0).filter((call) => call.startsWith('objet'));
    await open(me, 1);
    expect(itemsAsked().sort()).toEqual(['objet 60', 'objet 70', 'objet 999']);
    await open(me, 2);
    expect(itemsAsked()).toEqual([]);

    clock.now = new Date('2027-01-17T12:00:01Z');
    LEVELS[999] = 80;
    expect((await read(me, 1)).equipment.knownItemLevels).toBe(4);
    expect(itemsAsked()).toEqual(['objet 999']);
    delete LEVELS[999];
  });

  it('distingue une fiche introuvable d’une panne, sans retenir ni l’une ni l’autre', async () => {
    const { bnet, me, open } = await setupSheets();
    bnet.sheet = async () => null;
    const missing = await open(me, 1);
    expect(missing.statusCode).toBe(404);
    expect(missing.json().code).toBe('sheet_unavailable');

    bnet.sheet = async () => Promise.reject(new Error('panne'));
    const down = await open(me, 1);
    expect(down.statusCode).toBe(502);
    expect(down.json().code).toBe('blizzard_unavailable');

    bnet.sheet = async () => sheet(['HEAD:60']);
    expect((await open(me, 1)).statusCode).toBe(200);
  });

  it('garde les métiers connus quand Blizzard ne les donne pas, puis les redemande', async () => {
    const { bnet, calls, clock, me, open, read } = await setupSheets();
    const forge = { name: 'Forge', level: 290, maxLevel: 300, isPrimary: true };
    bnet.sheet = async () => sheet(['HEAD:60'], { professions: [forge] });
    await open(me, 1);
    clock.now = new Date('2027-01-10T13:00:00Z');
    bnet.lastPlayedAt = new Date('2027-01-10T12:45:00Z');
    bnet.sheet = async () => sheet(['HEAD:70'], { professions: null });
    expect(await read(me, 1)).toMatchObject({
      equipment: { averageItemLevel: 70 },
      professions: [forge],
    });

    // Le joueur n'a pas rejoué : seule la partie manquante justifie de relire le détail.
    calls.length = 0;
    clock.now = new Date('2027-01-10T14:00:00Z');
    bnet.sheet = async () => sheet(['HEAD:70'], { professions: [{ ...forge, level: 300 }] });
    expect((await read(me, 1)).professions).toMatchObject([{ level: 300 }]);
    calls.length = 0;
    clock.now = new Date('2027-01-10T15:00:00Z');
    await open(me, 1);
    expect(calls).toEqual(['fiche perso1-test']);
  });

  it('garde les statistiques connues quand Blizzard ne les donne pas, puis les redemande', async () => {
    const { bnet, calls, clock, me, open, read } = await setupSheets();
    await open(me, 1);
    clock.now = new Date('2027-01-10T13:00:00Z');
    bnet.lastPlayedAt = new Date('2027-01-10T12:45:00Z');
    bnet.sheet = async () => sheet(['HEAD:70'], { statistics: null });
    expect(await read(me, 1)).toMatchObject({
      equipment: { averageItemLevel: 70 },
      statistics: STATISTICS,
    });

    clock.now = new Date('2027-01-10T14:00:00Z');
    bnet.sheet = async () => sheet(['HEAD:70'], { statistics: { ...STATISTICS, health: 3300 } });
    expect((await read(me, 1)).statistics?.health).toBe(3300);
    calls.length = 0;
    clock.now = new Date('2027-01-10T15:00:00Z');
    await open(me, 1);
    expect(calls).toEqual(['fiche perso1-test']);
  });

  it("attend la prochaine partie pour compléter une fiche d'avant les statistiques", async () => {
    const { bnet, calls, clock, db, me, open, read } = await setupSheets();
    await open(me, 1);
    db.update(sheets).set({ statistics: null }).run();
    calls.length = 0;
    for (const hour of [13, 14]) {
      clock.now = new Date(`2027-01-10T${hour}:00:00Z`);
      expect((await read(me, 1)).statistics).toBeNull();
    }
    expect(calls).toEqual(['fiche perso1-test', 'fiche perso1-test']);

    clock.now = new Date('2027-01-10T15:00:00Z');
    bnet.lastPlayedAt = new Date('2027-01-10T14:30:00Z');
    expect((await read(me, 1)).statistics).toEqual(STATISTICS);
  });

  it('montre la dernière fiche connue pendant une panne', async () => {
    const { blizzard, clock, me, open, read } = await setupSheets();
    await open(me, 1);
    clock.now = new Date('2027-01-10T18:00:00Z');
    blizzard.character = async () => Promise.reject(new Error('panne'));
    expect((await read(me, 1)).equipment.averageItemLevel).toBe(60);
  });

  it("ne montre pas la fiche d'un autre personnage qui aurait repris le nom", async () => {
    const { blizzard, me, open } = await setupSheets();
    blizzard.character = async () => character(99);
    expect((await open(me, 1)).json().code).toBe('sheet_unavailable');
  });

  it('est introuvable quand les données du personnage ont été purgées', async () => {
    const { calls, db, me, open } = await setupSheets();
    db.delete(characters).where(eq(characters.id, 1)).run();
    expect((await open(me, 1)).statusCode).toBe(404);
    expect(calls).toEqual([]);
  });
});
