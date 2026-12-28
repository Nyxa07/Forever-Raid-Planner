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
      '/profile/wow/character/en-guilde': { ...profile, guild: { id: 5, name: 'Veilleurs' } },
      '/profile/wow/character/sans-guilde': profile,
      '/profile/wow/character/en-panne': 500,
    });
    const { characters, complete } = await client.accountCharacters('jeton');
    expect(complete).toBe(true);
    expect(characters.map((c) => [c.guildId, c.guildName])).toEqual([
      [5, 'Veilleurs'],
      [null, null],
      [undefined, undefined],
      [undefined, undefined],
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

  it("complète le niveau d'objet par Forever, puis Classic Era, puis renonce", async () => {
    const piece = (id: number, slot: string, level?: number) => ({
      item: { id },
      slot: { type: slot, name: slot },
      name: `Objet ${id}`,
      quality: { type: 'EPIC' },
      ...(level && { level: { value: level } }),
    });
    const { client } = clientFor({
      '/profile/wow/character/a-b/equipment': {
        equipped_items: [
          piece(1, 'HEAD', 66),
          piece(2, 'CHEST'),
          piece(3, 'LEGS'),
          piece(4, 'FEET'),
        ],
      },
      '/data/wow/item/2': { level: 71 },
      'classic:/data/wow/item/2': { level: 1 },
      'classic:/data/wow/item/3': { level: 60 },
      '/data/wow/media/item/1': { assets: [{ key: 'icon', value: 'https://render.test/1.jpg' }] },
    });
    const items = await client.equipment('a-b');
    expect(items?.map((i) => i.itemLevel)).toEqual([66, 71, 60, null]);
    expect(items?.map((i) => i.iconUrl)).toEqual(['https://render.test/1.jpg', null, null, null]);
  });
});
