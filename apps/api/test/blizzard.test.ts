import { describe, expect, it } from 'vitest';
import { createBlizzardClient } from '../src/blizzard/client.ts';

/** Faux réseau : associe un chemin à sa réponse, ou à un code d'échec ; 404 sinon. */
function clientFor(routes: Record<string, unknown>) {
  const calls: string[] = [];
  const warnings: string[] = [];
  const client = createBlizzardClient({
    clientId: 'id',
    clientSecret: 'secret',
    region: 'eu',
    redirectUri: 'http://localhost:4100/auth/callback',
    wait: async () => {},
    warn: (message) => warnings.push(message),
    fetch: async (input) => {
      const url = new URL(String(input));
      calls.push(decodeURIComponent(url.pathname) + url.search);
      if (url.pathname === '/token')
        return Response.json({ access_token: 'app', expires_in: 86_399 });
      const path = decodeURIComponent(url.pathname);
      const classic = url.searchParams.get('namespace')?.includes('classic1x');
      const route = routes[classic ? `classic:${path}` : path];
      const body = typeof route === 'function' ? route() : route;
      if (typeof body === 'number') return new Response('échec', { status: body });
      return body ? Response.json(body) : new Response('{}', { status: 404 });
    },
  });
  return { client, calls, warnings };
}

const listed = {
  id: 42,
  name: 'Sédexus',
  surname: 'Shimizu',
  level: 60,
  playable_class: { id: 1, name: 'Guerrier' },
  playable_race: { id: 2, name: 'Orc' },
  faction: { type: 'HORDE', name: 'Horde' },
  ruleset: { id: 2, name: 'Normal' },
};

describe('client Blizzard', () => {
  it('lit les personnages Forever et ignore une entrée illisible', async () => {
    const { client, calls } = clientFor({
      '/profile/user/wow': {
        wow_accounts: [
          { characters: [listed, { id: 'cassé' }] },
          { characters: [{ ...listed, id: 43 }] },
        ],
      },
    });
    const { characters, complete } = await client.accountCharacters('jeton');
    expect(complete).toBe(false);
    expect(characters.map((c) => c.id)).toEqual([42, 43]);
    expect(characters[0]).toMatchObject({
      slug: 'sédexus-shimizu',
      className: 'Guerrier',
      faction: 'HORDE',
    });
    expect(calls[0]).toContain('namespace=profile-forever-eu');
  });

  it('lit la guilde sur la fiche de chaque personnage, et la laisse inconnue sans fiche', async () => {
    const slugs = ['en-guilde', 'sans-guilde', 'sans-fiche', 'en-panne'];
    const profile = {
      ...listed,
      character_class: listed.playable_class,
      race: listed.playable_race,
    };
    const { client } = clientFor({
      '/profile/user/wow': {
        wow_accounts: [{ characters: slugs.map((slug, id) => ({ ...listed, id, slug })) }],
      },
      '/profile/wow/character/en-guilde': {
        ...profile,
        guild: { id: 5, name: 'Veilleurs', slug: 'veilleurs' },
      },
      '/profile/wow/character/sans-guilde': profile,
      '/profile/wow/character/en-panne': 500,
    });
    const { characters, complete } = await client.accountCharacters('jeton');
    expect(complete).toBe(true);
    expect(characters.map((c) => c.guild)).toEqual([
      { id: 5, name: 'Veilleurs', slug: 'veilleurs' },
      null,
      undefined,
      undefined,
    ]);
  });

  it('échoue si plus aucun personnage n’est lisible, et journalise les champs sans leur valeur', async () => {
    const { playable_class, ...renamed } = listed;
    const { client, warnings } = clientFor({
      '/profile/user/wow': {
        wow_accounts: [{ characters: [renamed, { ...renamed, id: 43, classe: playable_class }] }],
      },
    });
    await expect(client.accountCharacters('jeton')).rejects.toThrow('format inattendu');
    expect(warnings).toEqual([
      'Réponse Blizzard au format inattendu : personnage du compte (playable_class)',
    ]);
  });

  it('repose une question refusée car trop de requêtes sont parties', async () => {
    const answers: unknown[] = [
      429,
      429,
      { ...listed, character_class: { id: 1 }, race: { id: 2 } },
    ];
    const { client } = clientFor({ '/profile/wow/character/patient': () => answers.shift() });
    expect(await client.character('patient')).toMatchObject({ id: 42 });

    const { client: refused } = clientFor({ '/profile/wow/character/patient': 429 });
    await expect(refused.character('patient')).rejects.toMatchObject({ status: 429 });
  });

  it("ne demande qu'un jeton d'application pour des lectures simultanées", async () => {
    const { client, calls } = clientFor({});
    await Promise.all(['a', 'b', 'c'].map((slug) => client.character(slug)));
    expect(calls.filter((call) => call === '/token')).toHaveLength(1);
  });

  it('distingue un personnage introuvable d’une panne', async () => {
    const { client } = clientFor({ '/profile/wow/character/en-panne': 500 });
    expect(await client.character('inconnu-x')).toBeNull();
    await expect(client.character('en-panne')).rejects.toThrow('500');
  });

  it('lit la fiche détaillée, avec les métiers en français', async () => {
    const ids: Record<string, number> = { Armes: 161, Fureur: 164, Protection: 163 };
    const tree = (specialization_name: string, spent_points: number) => ({
      specialization: { id: ids[specialization_name] },
      specialization_name,
      spent_points,
    });
    const profession = (id: number, name: string, skill_points: number) => ({
      profession: { id, name },
      tiers: [{ skill_points, max_skill_points: 300 }],
    });
    const { client } = clientFor({
      '/profile/wow/character/a-b/equipment': {
        equipped_items: [
          {
            item: { id: 7 },
            slot: { type: 'HEAD', name: 'Tête' },
            name: 'Heaume',
            quality: { type: 'EPIC' },
            enchantments: [{ display_string: 'Enchanté : +8 Endurance' }],
          },
          { cassé: true },
        ],
      },
      '/profile/wow/character/a-b/specializations': {
        specialization_groups: [
          { is_active: false, specializations: [tree('Armes', 51)] },
          {
            is_active: true,
            specializations: [tree('Armes', 5), tree('Fureur', 0), tree('Protection', 46)],
          },
        ],
      },
      '/profile/wow/character/a-b/professions': {
        primaries: [profession(165, 'Leatherworking', 263), profession(9999, 'Jewels', 1)],
        secondaries: [profession(356, 'Fishing', 300)],
      },
    });
    expect(await client.sheet('a-b')).toEqual({
      equipment: [
        {
          slot: 'HEAD',
          slotName: 'Tête',
          itemId: 7,
          name: 'Heaume',
          quality: 'EPIC',
          itemLevel: null,
          enchantments: ['+8 Endurance'],
        },
      ],
      specializations: [
        { isActive: false, trees: [{ id: 161, name: 'Armes', points: 51 }] },
        {
          isActive: true,
          trees: [
            { id: 163, name: 'Protection', points: 46 },
            { id: 161, name: 'Armes', points: 5 },
          ],
        },
      ],
      professions: [
        { name: 'Travail du cuir', level: 263, maxLevel: 300, isPrimary: true },
        { name: 'Jewels', level: 1, maxLevel: 300, isPrimary: true },
        { name: 'Pêche', level: 300, maxLevel: 300, isPrimary: false },
      ],
    });
  });

  it("montre l'équipement même sans spécialisations ni métiers, et rien sans équipement", async () => {
    const { client, warnings } = clientFor({
      '/profile/wow/character/a-b/equipment': { equipped_items: [] },
      '/profile/wow/character/a-b/professions': { primaries: 'autre format' },
      '/profile/wow/character/sans-stuff/professions': { primaries: [] },
    });
    // null, et non une liste vide : l'app garde alors ce qu'elle connaissait.
    expect(await client.sheet('a-b')).toEqual({
      equipment: [],
      specializations: null,
      professions: null,
    });
    expect(warnings).toEqual(['Réponse Blizzard au format inattendu : métiers (primaries)']);
    expect(await client.sheet('sans-stuff')).toBeNull();
  });

  it("lit les membres d'une guilde, et signale une liste incomplète", async () => {
    const entry = (id: number) => ({
      rank: 5,
      character: { ...listed, id, slug: `m${id}`, playable_class: { id: 11 } },
    });
    const { client } = clientFor({
      '/data/wow/guild/veilleurs/roster': { members: [entry(1), entry(2)] },
      '/data/wow/guild/abimee/roster': { members: [entry(1), { character: {} }] },
    });
    const members = await client.guildMembers('veilleurs');
    expect(members).toMatchObject({
      members: [{ id: 1, slug: 'm1', level: 60, className: 'Druide' }, { id: 2 }],
      complete: true,
      asOf: expect.any(Date),
    });
    // Absents de la liste : les inventer écraserait ce que la fiche a donné.
    for (const unknown of ['raceName', 'rulesetName', 'guild'])
      expect(members?.members[0]).not.toHaveProperty(unknown);
    expect(await client.guildMembers('abimee')).toMatchObject({
      members: [{ id: 1 }],
      complete: false,
    });
    expect(await client.guildMembers('inconnue')).toBeNull();
  });

  it("complète le niveau d'un objet par Forever, puis Classic Era, puis renonce", async () => {
    const { client } = clientFor({
      '/data/wow/item/2': { level: 71 },
      'classic:/data/wow/item/2': { level: 1 },
      'classic:/data/wow/item/3': { level: 60 },
      '/data/wow/item/5': 500,
      '/data/wow/media/item/2': { assets: [{ key: 'icon', value: 'https://render.test/2.jpg' }] },
    });
    expect(await client.item(2)).toEqual({ level: 71, iconUrl: 'https://render.test/2.jpg' });
    expect(await client.item(3)).toEqual({ level: 60, iconUrl: null });
    expect(await client.item(4)).toEqual({ level: null, iconUrl: null });
    await expect(client.item(5)).rejects.toThrow('500');
  });

  it('espace ses requêtes pour rester sous la limite de Blizzard', async () => {
    const waits: number[] = [];
    const client = createBlizzardClient({
      clientId: 'id',
      clientSecret: 'secret',
      region: 'eu',
      redirectUri: 'http://localhost:4100/auth/callback',
      now: () => 1_000,
      wait: async (ms) => {
        waits.push(ms);
      },
      fetch: async (input) =>
        String(input).endsWith('/token')
          ? Response.json({ access_token: 'app', expires_in: 86_399 })
          : new Response('{}', { status: 404 }),
    });
    await Promise.all(['a', 'b', 'c'].map((slug) => client.character(slug)));
    expect(waits).toEqual([20, 40, 60]);
  });
});
