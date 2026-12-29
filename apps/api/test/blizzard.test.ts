import { describe, expect, it } from 'vitest';
import { createBlizzardClient } from '../src/blizzard/client.ts';
import { NO_DETAILS } from './helpers.ts';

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
      const route = routes[path];
      const body = typeof route === 'function' ? route() : route;
      if (typeof body === 'number') return new Response('échec', { status: body });
      return body ? Response.json(body) : new Response('{}', { status: 404 });
    },
  });
  return { client, calls, warnings };
}

/** Une caractéristique, puis un pourcentage, tels que Blizzard les décrit. */
const total = (effective: number, base = 0) => ({ base, effective });
const percent = (value: number) => ({ rating_bonus: 0, value, rating_normalized: 0 });

/** Réponse réelle d'un guerrier Protection, sans arme en main gauche. */
const WARRIOR_STATISTICS = {
  health: 8114,
  power: 100,
  power_type: { name: 'Rage', id: 1 },
  speed: percent(0),
  strength: total(293, 120),
  agility: total(141, 80),
  intellect: total(30, 30),
  stamina: total(447, 110),
  melee_crit: percent(15.09),
  melee_haste: percent(0),
  mastery: percent(0),
  bonus_armor: 130,
  lifesteal: percent(0),
  versatility: 0,
  avoidance: percent(0),
  attack_power: 774,
  main_hand_damage_min: 220.69144,
  main_hand_damage_max: 296.59143,
  main_hand_speed: 2.2,
  main_hand_dps: 117.56428,
  off_hand_damage_min: 0,
  off_hand_damage_max: 0,
  off_hand_speed: 2,
  off_hand_dps: 0,
  spell_power: 0,
  spell_penetration: 0,
  spell_crit: percent(3),
  mana_regen: 0,
  mana_regen_combat: 0,
  armor: total(7448, 130),
  dodge: percent(11.981247),
  parry: percent(13),
  block: percent(13),
  ranged_crit: percent(6.05),
  ranged_haste: percent(0),
  spell_haste: percent(0),
  spirit: total(49, 45),
  defense: total(375, 300),
  fire_resistance: total(13, 13),
  shadow_resistance: total(0),
  nature_resistance: total(43, 43),
  arcane_resistance: total(0),
  frost_resistance: total(0),
  ranged_attack_power: 350,
  ranged_damage_min: 226.25,
  ranged_damage_max: 293.25,
  expertise: 4.9,
  off_hand_expertise: 4.9,
  armor_penetration: 0,
  spell_healing: 0,
  melee_hit: percent(6.2),
  off_hand_hit: percent(6.2),
  ranged_hit: percent(6.2),
  spell_hit: percent(6.2),
};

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
          details: NO_DETAILS,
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
      statistics: null,
    });
  });

  it("montre l'équipement même sans le reste, et rien sans équipement", async () => {
    const { client, warnings } = clientFor({
      '/profile/wow/character/a-b/equipment': { equipped_items: [] },
      '/profile/wow/character/a-b/professions': { primaries: 'autre format' },
      '/profile/wow/character/a-b/statistics': 500,
      '/profile/wow/character/sans-stuff/professions': { primaries: [] },
    });
    // null, et non une liste vide : l'app garde alors ce qu'elle connaissait.
    expect(await client.sheet('a-b')).toEqual({
      equipment: [],
      specializations: null,
      professions: null,
      statistics: null,
    });
    expect(warnings).toEqual(['Réponse Blizzard au format inattendu : métiers (primaries)']);
    expect(await client.sheet('sans-stuff')).toBeNull();
  });

  it('lit les statistiques totales, sans celles que Forever ignore', async () => {
    const { client } = clientFor({
      '/profile/wow/character/a-b/equipment': { equipped_items: [] },
      '/profile/wow/character/a-b/statistics': WARRIOR_STATISTICS,
    });
    expect((await client.sheet('a-b'))?.statistics).toEqual({
      health: 8114,
      resource: { name: 'Rage', max: 100 },
      strength: 293,
      agility: 141,
      stamina: 447,
      intellect: 30,
      spirit: 49,
      armor: 7448,
      defense: 375,
      dodge: 11.981247,
      parry: 13,
      block: 13,
      melee: {
        mainHand: { min: 220.69144, max: 296.59143 },
        offHand: null,
        attackPower: 774,
        hit: 6.2,
        crit: 15.09,
        haste: 0,
        expertise: 4.9,
      },
      ranged: {
        weapon: { min: 226.25, max: 293.25 },
        attackPower: 350,
        hit: 6.2,
        crit: 6.05,
        haste: 0,
      },
      spells: { power: 0, healing: 0, hit: 6.2, crit: 3, haste: 0, penetration: 0 },
      manaRegen: null,
      resistances: { fire: 13, nature: 43, frost: 0, shadow: 0, arcane: 0 },
    });
  });

  it('ne lit de mana que chez qui en a, et de dégâts que là où il y a une arme', async () => {
    const { client } = clientFor({
      '/profile/wow/character/a-b/equipment': { equipped_items: [] },
      '/profile/wow/character/a-b/statistics': {
        ...WARRIOR_STATISTICS,
        power: 6018,
        power_type: { name: 'Mana', id: 0 },
        mana_regen: 219,
        mana_regen_combat: 115,
        // Les poings, que Blizzard compte faute d'arme.
        off_hand_damage_min: 56.21,
        off_hand_damage_max: 56.21,
      },
    });
    expect((await client.sheet('a-b'))?.statistics).toMatchObject({
      resource: { name: 'Mana', max: 6018 },
      manaRegen: { resting: 219, casting: 115 },
      melee: { offHand: null },
    });
  });

  /** Lit les détails d'une seule pièce, décrite comme le fait Blizzard. */
  async function detailsOf(piece: object) {
    const { client, warnings } = clientFor({
      '/profile/wow/character/a-b/equipment': {
        equipped_items: [{ item: { id: 7 }, slot: { type: 'MAIN_HAND' }, ...piece }],
      },
    });
    const sheet = await client.sheet('a-b');
    return { details: sheet?.equipment[0]?.details, warnings };
  }
  const shown = (display_string: string) => ({ display_string });

  it("reprend les textes de l'infobulle du jeu", async () => {
    const stat = (text: string, r: number) => ({
      display: { ...shown(text), color: { r, g: 255, b: r, a: 1 } },
    });
    const { details } = await detailsOf({
      binding: { type: 'ON_ACQUIRE', name: 'Lié quand ramassé' },
      unique_equipped: 'Unique',
      inventory_type: { type: 'TWOHWEAPON', name: 'Deux mains' },
      item_subclass: { id: 5, name: 'Masse' },
      weapon: {
        damage: { min_value: 142, ...shown('Dégâts : 142 - 214') },
        attack_speed: { value: 3300, ...shown('Vitesse 3,30') },
        dps: { value: 53.9, ...shown('(53,9 dégâts par seconde)') },
      },
      armor: { value: 60, display: shown('Armure : 60') },
      stats: [
        stat('+18 Force', 255),
        { is_equip_bonus: true, display: shown('+14 Score de crit.') },
        stat('+10 à la résistance Feu', 0),
      ],
      spells: [{ description: 'Equipé : Immunisé au désarmement.' }],
      set: {
        ...shown('Les Cinq tonnerres (2/8)'),
        effects: [
          { required_count: 2, is_active: true, ...shown('Complet : +8 Endurance.') },
          { required_count: 4, ...shown('(4) Ensemble : +40 Force.') },
        ],
      },
      requirements: {
        level: { value: 60, ...shown('Niveau 60 requis') },
        playable_classes: shown('Classes : Chaman'),
      },
    });
    expect(details).toEqual({
      restrictions: ['Lié quand ramassé', 'Unique'],
      position: 'Deux mains',
      type: 'Masse',
      weapon: {
        damage: 'Dégâts : 142 - 214',
        speed: 'Vitesse 3,30',
        dps: '(53,9 dégâts par seconde)',
      },
      armor: 'Armure : 60',
      stats: [
        { text: '+18 Force', isBonus: false },
        { text: '+14 Score de crit.', isBonus: true },
        { text: '+10 à la résistance Feu', isBonus: true },
      ],
      effects: ['Equipé : Immunisé au désarmement.'],
      set: {
        name: 'Les Cinq tonnerres (2/8)',
        bonuses: [
          { text: 'Complet : +8 Endurance.', isActive: true },
          { text: '(4) Ensemble : +40 Force.', isActive: false },
        ],
      },
      requirements: ['Classes : Chaman', 'Niveau 60 requis'],
    });
  });

  it("n'invente rien quand un texte manque, est vide ou ne se montre pas en jeu", async () => {
    const { details, warnings } = await detailsOf({
      unique_equipped: '',
      limit_category: 'Unique - Équipé : Bague de Don (1)',
      item_subclass: { name: 'Divers' },
      is_subclass_hidden: true,
      weapon: { damage: shown('Ajoute 13 dégâts par seconde') },
      armor: {},
      stats: [{}, { display: shown('') }],
      spells: [{ description: null }],
      set: { effects: [{ required_count: 2 }] },
      requirements: {},
    });
    expect(details).toEqual({
      ...NO_DETAILS,
      restrictions: ['Unique - Équipé : Bague de Don (1)'],
      weapon: { damage: 'Ajoute 13 dégâts par seconde', speed: null, dps: null },
    });
    expect(warnings).toEqual([]);
  });

  it('garde une pièce dont les détails ont changé de format', async () => {
    const { details, warnings } = await detailsOf({ stats: 'autre format' });
    expect(details).toEqual(NO_DETAILS);
    expect(warnings).toEqual([
      "Réponse Blizzard au format inattendu : détails d'une pièce (stats)",
    ]);
  });

  it("lit les membres d'une guilde, et signale une liste incomplète", async () => {
    const entry = (id: number) => ({
      rank: 5,
      character: { ...listed, id, slug: `m${id}`, playable_class: { id: 11 } },
    });
    const { client } = clientFor({
      '/data/wow/guild/veilleurs/roster': {
        members: [entry(1), { ...entry(2), rank: undefined }],
      },
      '/data/wow/guild/abimee/roster': { members: [entry(1), { character: {} }] },
    });
    const members = await client.guildMembers('veilleurs');
    expect(members).toMatchObject({
      members: [
        { id: 1, slug: 'm1', level: 60, className: 'Druide', rank: 5 },
        { id: 2, rank: null },
      ],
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

  it("lit le niveau et l'icône d'un objet, s'ils sont publiés", async () => {
    const { client } = clientFor({
      '/data/wow/item/2': { level: 71 },
      '/data/wow/item/5': 500,
      '/data/wow/media/item/2': { assets: [{ key: 'icon', value: 'https://render.test/2.jpg' }] },
    });
    expect(await client.item(2)).toEqual({ level: 71, iconUrl: 'https://render.test/2.jpg' });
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
