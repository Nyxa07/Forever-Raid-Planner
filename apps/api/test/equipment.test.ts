import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import type { BlizzardItem } from '../src/blizzard/client.ts';
import { characters } from '../src/db/schema.ts';
import { raidInput, setupRaid } from './helpers.ts';

const item = (slot: string, itemLevel: number | null): BlizzardItem => ({
  slot,
  slotName: slot,
  itemId: 1,
  name: `Objet ${slot}`,
  quality: 'EPIC',
  itemLevel,
  iconUrl: null,
  enchantments: [],
});

/** Un inscrit dont l'équipement simulé peut changer, et la liste des appels à Blizzard. */
async function setupEquipment() {
  const ctx = await setupRaid();
  const player = await ctx.join(2);
  const calls: string[] = [];
  const answer = { next: async (): Promise<BlizzardItem[] | null> => [item('HEAD', 60)] };
  ctx.blizzard.equipment = async (slug) => {
    calls.push(slug);
    return answer.next();
  };
  const url = `${ctx.url}/signups/${player.signupId}/equipment`;
  return { ...ctx, player, calls, answer, equipmentUrl: url };
}

describe('équipement', () => {
  it('fait la moyenne des niveaux connus, hors chemise, tabard et munitions', async () => {
    const { answer, equipmentUrl, player } = await setupEquipment();
    const items = [
      item('HEAD', 66),
      item('CHEST', 71),
      item('LEGS', null),
      item('SHIRT', 1),
      item('TABARD', 1),
      item('AMMO', null),
    ];
    answer.next = async () => items;
    expect((await player.call('GET', equipmentUrl)).json()).toEqual({
      items,
      averageItemLevel: 68.5,
      knownItemLevels: 2,
      countedItems: 3,
      fetchedAt: '2027-01-10T12:00:00.000Z',
    });
  });

  it("n'invente pas de moyenne quand aucun niveau n'est connu", async () => {
    const { answer, equipmentUrl, player } = await setupEquipment();
    answer.next = async () => [item('HEAD', null), item('SHIRT', 1)];
    expect((await player.call('GET', equipmentUrl)).json()).toMatchObject({
      averageItemLevel: null,
      knownItemLevels: 0,
      countedItems: 1,
    });
  });

  it("se montre à l'inscrit et aux gestionnaires, à personne d'autre", async () => {
    const { calls, equipmentUrl, join, owner, player } = await setupEquipment();
    expect((await player.call('GET', equipmentUrl)).statusCode).toBe(200);
    expect((await owner.call('GET', equipmentUrl)).statusCode).toBe(200);
    expect(calls).toEqual(['perso2-test']);

    const refused = await (await join(3)).call('GET', equipmentUrl);
    expect(refused.statusCode).toBe(403);
    expect(refused.json().code).toBe('forbidden');
  });

  it("ne donne pas accès, par son propre raid, à l'inscrit d'un autre raid", async () => {
    const { login, player } = await setupEquipment();
    const stranger = await login('5');
    const own = (await stranger.call('POST', '/api/raids', raidInput())).json();
    const res = await stranger.call(
      'GET',
      `/api/raids/${own.id}/signups/${player.signupId}/equipment`,
    );
    expect(res.statusCode).toBe(404);
    expect(res.json().code).toBe('not_found');
  });

  it('garde le résultat 15 minutes', async () => {
    const { answer, calls, clock, equipmentUrl, player } = await setupEquipment();
    await player.call('GET', equipmentUrl);
    answer.next = async () => [item('HEAD', 70)];

    clock.now = new Date('2027-01-10T12:14:59Z');
    expect((await player.call('GET', equipmentUrl)).json()).toMatchObject({
      averageItemLevel: 60,
      fetchedAt: '2027-01-10T12:00:00.000Z',
    });
    clock.now = new Date('2027-01-10T12:15:00Z');
    expect((await player.call('GET', equipmentUrl)).json()).toMatchObject({ averageItemLevel: 70 });
    expect(calls).toHaveLength(2);
  });

  it('distingue un équipement introuvable d’une panne de Blizzard, sans retenir ni l’un ni l’autre', async () => {
    const { answer, equipmentUrl, player } = await setupEquipment();
    answer.next = async () => null;
    const missing = await player.call('GET', equipmentUrl);
    expect(missing.statusCode).toBe(404);
    expect(missing.json().code).toBe('equipment_unavailable');

    answer.next = async () => Promise.reject(new Error('panne'));
    const down = await player.call('GET', equipmentUrl);
    expect(down.statusCode).toBe(502);
    expect(down.json().code).toBe('blizzard_unavailable');

    answer.next = async () => [item('HEAD', 60)];
    expect((await player.call('GET', equipmentUrl)).statusCode).toBe(200);
  });

  it('est introuvable quand les données du personnage ont été purgées', async () => {
    const { calls, db, equipmentUrl, player } = await setupEquipment();
    db.delete(characters).where(eq(characters.id, 2)).run();
    const res = await player.call('GET', equipmentUrl);
    expect(res.statusCode).toBe(404);
    expect(res.json().code).toBe('equipment_unavailable');
    expect(calls).toEqual([]);
  });
});
