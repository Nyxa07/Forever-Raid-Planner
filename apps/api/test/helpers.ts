import type {
  ItemDetails,
  RaidDetail,
  RaidInput,
  Roster,
  SignupInput,
  Statistics,
} from '@frp/shared';
import { buildApp } from '../src/app.ts';
import type {
  BlizzardCharacter,
  BlizzardClient,
  BlizzardSheet,
  GuildMember,
} from '../src/blizzard/client.ts';
import { openDb } from '../src/db/index.ts';
import type { DiscordClient, DiscordMessage, Webhook } from '../src/discord.ts';

export const WEB = 'http://localhost:8100';

export function character(id: number, over: Partial<BlizzardCharacter> = {}): BlizzardCharacter {
  return {
    id,
    name: `Perso${id}`,
    surname: 'Test',
    slug: `perso${id}-test`,
    level: 60,
    classId: 1,
    className: 'Guerrier',
    raceName: 'Orc',
    faction: 'HORDE',
    rulesetName: 'Normal',
    ...over,
  };
}

export const VEILLEURS = { id: 5, name: 'Veilleurs', slug: 'veilleurs' };
export const RIVAUX = { id: 6, name: 'Rivaux', slug: 'rivaux' };

/** Un personnage tel que le décrit la liste de sa guilde. */
export function toGuildMember(member: BlizzardCharacter, rank: number | null): GuildMember {
  const { guild: _, lastPlayedAt: __, raceName: ___, rulesetName: ____, ...listed } = member;
  return { ...listed, rank };
}

/** Ce que devient une pièce dont Blizzard ne dit rien. */
export const NO_DETAILS: ItemDetails = {
  restrictions: [],
  position: null,
  type: null,
  weapon: null,
  armor: null,
  stats: [],
  effects: [],
  set: null,
  requirements: [],
};

/** Statistiques d'un mage quelconque. */
export const STATISTICS: Statistics = {
  health: 3175,
  resource: { name: 'Mana', max: 4681 },
  strength: 25,
  agility: 45,
  stamina: 139,
  intellect: 235,
  spirit: 188,
  armor: 761,
  defense: 288,
  dodge: 5.03,
  parry: 0,
  block: 0,
  melee: {
    mainHand: { min: 22.4, max: 40.4 },
    offHand: null,
    attackPower: 15,
    hit: 0.9,
    crit: 3.41,
    haste: 0,
    expertise: 0,
  },
  ranged: { weapon: { min: 72.5, max: 135 }, attackPower: 0, hit: 0.9, crit: 8.01, haste: 0 },
  spells: { power: 247, healing: 247, hit: 6.9, crit: 6.65, haste: 0, penetration: 15 },
  manaRegen: { resting: 148, casting: 0 },
  resistances: { fire: 0, nature: 0, frost: 25, shadow: 0, arcane: 0 },
};

/** Fiche dont chaque pièce est « EMPLACEMENT:identifiant d'objet ». */
export const sheet = (pieces: string[], over: Partial<BlizzardSheet> = {}): BlizzardSheet => ({
  equipment: pieces.map((piece) => {
    const [slot = '', itemId] = piece.split(':');
    return {
      slot,
      slotName: slot,
      itemId: Number(itemId),
      name: `Objet ${itemId}`,
      quality: 'RARE',
      itemLevel: null,
      enchantments: [],
      details: NO_DETAILS,
    };
  }),
  specializations: [],
  professions: [],
  statistics: STATISTICS,
  ...over,
});

/**
 * Battle.net simulé : le code OAuth « 7 » connecte le compte 7, avec les personnages donnés. Leurs
 * guildes ne listent que ceux dont `ranks` donne le rang ; sans lui, elles sont illisibles.
 */
export function fakeBlizzard(
  accounts: Record<string, BlizzardCharacter[]> = {},
  ranks?: Record<number, number>,
) {
  const client: BlizzardClient = {
    authorizeUrl: (state) => `https://bnet.test/authorize?state=${state}`,
    exchangeCode: async (code) => `token-${code}`,
    account: async (token) => {
      const id = token.replace('token-', '');
      return { id, battletag: `Joueur${id}#1234` };
    },
    accountCharacters: async (token) => {
      const characters = accounts[token.replace('token-', '')] ?? [];
      return { characters, complete: characters.length > 0 };
    },
    character: async () => null,
    sheet: async () => null,
    guildMembers: async (slug) =>
      ranks
        ? {
            members: Object.values(accounts)
              .flat()
              .filter(({ id, guild }) => guild?.slug === slug && id in ranks)
              .map((member) => toGuildMember(member, ranks[member.id] ?? null)),
            complete: false,
            asOf: new Date(0),
          }
        : null,
    item: async () => ({ level: null, iconUrl: null }),
  };
  return client;
}

/** Discord simulé : ne connaît que les webhooks de `known`, par adresse, et garde ce qui y est publié. */
export function fakeDiscord(known: Record<string, Webhook> = {}) {
  const posts: { id: string; message: DiscordMessage }[] = [];
  const client: DiscordClient = {
    findWebhook: async (address) => known[address] ?? null,
    post: async ({ id }, message) => {
      if (!Object.values(known).some((webhook) => webhook.id === id)) return false;
      posts.push({ id, message });
      return true;
    },
  };
  return { ...client, known, posts };
}

export async function setup(
  blizzard: BlizzardClient = fakeBlizzard(),
  discord: DiscordClient = fakeDiscord(),
) {
  const clock = { now: new Date('2027-01-10T12:00:00Z') };
  const db = openDb(':memory:');
  const app = await buildApp({
    db,
    blizzard,
    discord,
    config: { webUrl: WEB, behindProxy: false },
    now: () => clock.now,
  });

  /** Parcourt la vraie connexion et renvoie un client HTTP authentifié. */
  async function login(account: string, returnTo = '/') {
    const start = await app.inject({ url: '/api/auth/login', query: { returnTo } });
    const state = new URL(start.headers.location as string).searchParams.get('state') ?? '';
    const pending = start.cookies[0];
    const done = await app.inject({
      url: '/auth/callback',
      query: { code: account, state },
      cookies: { [pending?.name ?? '']: pending?.value ?? '' },
    });
    const session = done.cookies.find((c) => c.name === 'frp_session');
    const cookies = { frp_session: session?.value ?? '' };
    const call = (
      method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
      url: string,
      body?: object,
    ) =>
      app.inject({
        method,
        url,
        cookies,
        headers: { origin: WEB },
        ...(body && { payload: body }),
      });
    return { location: done.headers.location as string, call };
  }

  return { app, db, clock, login };
}

export type Player = Awaited<ReturnType<Awaited<ReturnType<typeof setup>>['login']>>;

export const raidInput = (over: Partial<RaidInput> = {}) => ({
  title: 'Hyjal du mercredi',
  instance: 'hyjal-summit',
  startsAt: '2027-01-13T19:30:00.000Z',
  raidSize: 20,
  description: '',
  guildId: null,
  ...over,
});

/** Complète les groupes donnés jusqu'au nombre qu'impose la taille du raid. */
export const fillGroups = (groups: Roster['groups'] = [], raidSize = 20): Roster['groups'] =>
  Array.from(
    { length: raidSize / 5 },
    (_, i) => groups[i] ?? { name: `Groupe ${i + 1}`, signupIds: [] },
  );

/** Raid ouvert créé par le compte 1. Chaque compte n, de 1 à 5, possède le personnage n. */
export async function setupRaid() {
  const blizzard = fakeBlizzard(
    Object.fromEntries([1, 2, 3, 4, 5].map((n) => [n, [character(n)]])),
  );
  const ctx = await setup(blizzard);
  const owner = await ctx.login('1');
  const created: RaidDetail = (await owner.call('POST', '/api/raids', raidInput())).json();
  const url = `/api/raids/${created.id}`;

  const read = async (player: Player): Promise<RaidDetail> =>
    (await player.call('GET', url)).json();
  const signup = (player: Player, characterId: number, over: Partial<SignupInput> = {}) =>
    player.call('PUT', `${url}/signup`, {
      characterId,
      spec: 'warrior-fury',
      attendance: 'present',
      ...over,
    });
  /** Connecte le compte n et l'inscrit ; renvoie aussi ses identifiants. */
  const join = async (n: number, over: Partial<SignupInput> = {}) => {
    const player = await ctx.login(String(n));
    const raid: RaidDetail = (await signup(player, n, over)).json();
    const mine = raid.signups.find((s) => s.playerName === `Joueur${n}`);
    if (!mine) throw new Error(`inscription du compte ${n} refusée`);
    return { ...player, signupId: mine.id, userId: mine.userId };
  };
  return { ...ctx, blizzard, owner, url, read, signup, join };
}
