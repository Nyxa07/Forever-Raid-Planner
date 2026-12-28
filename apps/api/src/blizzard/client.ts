import { setTimeout as sleep } from 'node:timers/promises';
import type { Faction } from '@frp/shared';
import { z } from 'zod';

/** Un personnage tel que l'app le connaît, débarrassé du format Blizzard. */
export interface BlizzardCharacter {
  id: number;
  name: string;
  surname: string;
  slug: string;
  level: number;
  classId: number;
  className: string;
  raceName: string;
  faction: Faction;
  rulesetName: string | null;
  /** null sans guilde ; absent quand la guilde n'a pas pu être lue. */
  guildId?: number | null;
  guildName?: string | null;
}

export interface CharacterList {
  characters: BlizzardCharacter[];
  /** Faux si la liste est vide ou partiellement illisible : une absence ne prouve alors rien. */
  complete: boolean;
}

export interface BlizzardItem {
  slot: string;
  slotName: string;
  itemId: number;
  name: string;
  quality: string;
  itemLevel: number | null;
  iconUrl: string | null;
  enchantments: string[];
}

/** Seule porte vers Battle.net. L'API Forever n'est pas documentée : toute surprise se traite ici. */
export interface BlizzardClient {
  authorizeUrl(state: string): string;
  /** Échange le code OAuth contre un token utilisateur, à ne jamais conserver. */
  exchangeCode(code: string): Promise<string>;
  account(userToken: string): Promise<{ id: string; battletag: string }>;
  accountCharacters(userToken: string): Promise<CharacterList>;
  /** null si le personnage est introuvable : niveau < 10, jamais déconnecté, partage désactivé, ou à tort. */
  character(slug: string): Promise<BlizzardCharacter | null>;
  equipment(slug: string): Promise<BlizzardItem[] | null>;
}

export class BlizzardError extends Error {
  readonly status: number | null;

  constructor(message: string, status: number | null) {
    super(message);
    this.status = status;
  }
}

const OAUTH = 'https://oauth.battle.net';
const TIMEOUT_MS = 10_000;
const MAX_CONCURRENT = 20;
const DAY_MS = 86_400_000;
/** Attentes avant de reposer une question refusée car trop de requêtes sont parties à la fois. */
const RETRY_AFTER_MS = [1_000, 3_000];

const named = z.object({ id: z.number(), name: z.string().nullish() });
const factionField = z
  .object({ type: z.string() })
  .nullish()
  .transform((f): Faction => (f?.type === 'ALLIANCE' || f?.type === 'HORDE' ? f.type : 'NEUTRAL'));

const baseCharacter = z.object({
  id: z.number(),
  name: z.string(),
  surname: z.string().nullish(),
  slug: z.string().nullish(),
  level: z.number(),
  faction: factionField,
  ruleset: z.object({ name: z.string().nullish() }).nullish(),
});
const listedCharacter = baseCharacter.extend({ playable_class: named, playable_race: named });
const profileCharacter = baseCharacter.extend({
  character_class: named,
  race: named,
  guild: z.object({ id: z.number(), name: z.string() }).nullish(),
});

const equipped = z.object({
  item: z.object({ id: z.number() }),
  slot: z.object({ type: z.string(), name: z.string().nullish() }),
  name: z.string().nullish(),
  quality: z.object({ type: z.string() }).nullish(),
  level: z.object({ value: z.number() }).nullish(),
  enchantments: z.array(z.object({ display_string: z.string().nullish() })).nullish(),
});

/** Forever adresse un personnage par « prénom-nom » en minuscules, sans royaume. */
export function characterSlug(name: string, surname: string): string {
  return [name, surname].filter(Boolean).join('-').toLowerCase();
}

function toCharacter(
  c: z.infer<typeof baseCharacter>,
  cls: z.infer<typeof named>,
  race: z.infer<typeof named>,
): BlizzardCharacter {
  const surname = c.surname ?? '';
  return {
    id: c.id,
    name: c.name,
    surname,
    slug: c.slug ?? characterSlug(c.name, surname),
    level: c.level,
    classId: cls.id,
    className: cls.name ?? 'Classe inconnue',
    raceName: race.name ?? 'Race inconnue',
    faction: c.faction,
    rulesetName: c.ruleset?.name ?? null,
  };
}

export interface BlizzardOptions {
  clientId: string;
  clientSecret: string;
  region: string;
  redirectUri: string;
  fetch?: typeof fetch;
  now?: () => number;
  wait?: (ms: number) => Promise<void>;
  /** Prévenu, une fois par cas, qu'une réponse n'a plus le format attendu. */
  warn?: (message: string) => void;
}

export function createBlizzardClient(options: BlizzardOptions): BlizzardClient {
  const { clientId, clientSecret, region, redirectUri } = options;
  const doFetch = options.fetch ?? fetch;
  const now = options.now ?? Date.now;
  const wait = options.wait ?? sleep;
  const warn = options.warn ?? console.warn;
  const api = `https://${region}.api.blizzard.com`;

  let active = 0;
  const waiting: (() => void)[] = [];
  let appToken: { value: Promise<string>; expiresAt: number } | null = null;
  const itemCache = new Map<string, { value: unknown; expiresAt: number }>();

  const warned = new Set<string>();
  /** Lit une réponse, ou null si son format a changé. Seuls les noms des champs sont journalisés. */
  function read<T>(what: string, schema: z.ZodType<T>, body: unknown): T | null {
    const parsed = schema.safeParse(body);
    if (parsed.success) return parsed.data;
    const fields = [...new Set(parsed.error.issues.map((issue) => issue.path.join('.')))].join(
      ', ',
    );
    const message = `Réponse Blizzard au format inattendu : ${what} (${fields})`;
    if (!warned.has(message)) warn(message);
    warned.add(message);
    return null;
  }

  /** Garde les entrées valides : un personnage au format inattendu ne doit pas bloquer les autres. */
  const keepValid = <T>(what: string, schema: z.ZodType<T>, entries: unknown[]): T[] =>
    entries.flatMap((entry) => read(what, schema, entry) ?? []);

  async function request(url: string, init: RequestInit): Promise<Response> {
    if (active >= MAX_CONCURRENT) await new Promise<void>((resolve) => waiting.push(resolve));
    else active++;
    try {
      return await doFetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch (cause) {
      throw new BlizzardError(`Battle.net injoignable (${(cause as Error).name})`, null);
    } finally {
      // Une requête en attente reprend directement la place libérée.
      const next = waiting.shift();
      if (next) next();
      else active--;
    }
  }

  async function token(body: Record<string, string>) {
    const res = await request(`${OAUTH}/token`, {
      method: 'POST',
      headers: {
        authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`,
      },
      body: new URLSearchParams(body),
    });
    if (!res.ok) throw new BlizzardError('Battle.net a refusé la connexion', res.status);
    return z.object({ access_token: z.string(), expires_in: z.number() }).parse(await res.json());
  }

  /** Un seul jeton demandé à la fois, partagé par toutes les requêtes qui l'attendent. */
  function getAppToken(): Promise<string> {
    if (appToken && appToken.expiresAt > now()) return appToken.value;
    const requested = { value: Promise.resolve(''), expiresAt: Number.POSITIVE_INFINITY };
    requested.value = token({ grant_type: 'client_credentials' }).then(
      (t) => {
        requested.expiresAt = now() + (t.expires_in - 300) * 1000;
        return t.access_token;
      },
      (error) => {
        appToken = null;
        throw error;
      },
    );
    appToken = requested;
    return requested.value;
  }

  /** Renvoie null sur 404, lève BlizzardError sur tout autre échec. */
  async function get(
    path: string,
    kind: 'profile-forever' | 'static-forever' | 'static-classic1x',
    userToken?: string,
  ): Promise<unknown | null> {
    const url = `${api}${path}?namespace=${kind}-${region}&locale=fr_FR`;
    const bearer = userToken ?? (await getAppToken());
    const ask = () => request(url, { headers: { authorization: `Bearer ${bearer}` } });
    let res = await ask();
    for (const delay of RETRY_AFTER_MS) {
      if (res.status !== 429) break;
      await wait(delay);
      res = await ask();
    }
    if (res.status === 404) return null;
    if (!res.ok) throw new BlizzardError(`Réponse ${res.status} de l'API Blizzard`, res.status);
    return res.json();
  }

  /** Données d'objet : stables et partagées, gardées un jour. Un échec vaut « inconnu ». */
  async function itemData<T>(
    path: string,
    schema: z.ZodType<T>,
    kind: 'static-forever' | 'static-classic1x' = 'static-forever',
  ): Promise<T | null> {
    const key = `${kind}${path}`;
    const hit = itemCache.get(key);
    if (hit && hit.expiresAt > now()) return hit.value as T | null;
    try {
      const body = await get(path, kind);
      const value = body ? read('objet', schema, body) : null;
      itemCache.set(key, { value, expiresAt: now() + DAY_MS });
      return value;
    } catch {
      return null;
    }
  }

  async function itemIcon(id: number): Promise<string | null> {
    const media = await itemData(
      `/data/wow/media/item/${id}`,
      z.object({ assets: z.array(z.object({ key: z.string(), value: z.string() })) }),
    );
    return media?.assets.find((a) => a.key === 'icon')?.value ?? null;
  }

  /**
   * Forever ne décrit qu'une partie de ses objets. Classic Era partage les identifiants et niveaux
   * des objets d'origine et sert de repli ; les objets propres à Forever restent inconnus.
   */
  async function itemLevel(id: number): Promise<number | null> {
    const path = `/data/wow/item/${id}`;
    const schema = z.object({ level: z.number() });
    const item =
      (await itemData(path, schema)) ?? (await itemData(path, schema, 'static-classic1x'));
    return item?.level ?? null;
  }

  async function character(slug: string): Promise<BlizzardCharacter | null> {
    const body = await get(`/profile/wow/character/${encodeURIComponent(slug)}`, 'profile-forever');
    if (!body) return null;
    const profile = read('fiche de personnage', profileCharacter, body);
    if (!profile) throw new BlizzardError('Fiche personnage au format inattendu', null);
    const { character_class, race, guild } = profile;
    return {
      ...toCharacter(profile, character_class, race),
      guildId: guild?.id ?? null,
      guildName: guild?.name ?? null,
    };
  }

  /**
   * Complète un personnage par sa guilde, lue sur sa fiche. Une panne la laisse inconnue, comme une
   * fiche introuvable : l'API répond parfois 404 à tort, et le joueur perdrait ses raids de guilde.
   */
  async function withGuild(listed: BlizzardCharacter): Promise<BlizzardCharacter> {
    const profile = await character(listed.slug).catch(() => null);
    if (!profile) return listed;
    return { ...listed, guildId: profile.guildId, guildName: profile.guildName };
  }

  return {
    character,

    authorizeUrl(state) {
      const query = new URLSearchParams({
        client_id: clientId,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: 'openid wow.profile',
        state,
      });
      return `${OAUTH}/authorize?${query}`;
    },

    async exchangeCode(code) {
      const t = await token({ grant_type: 'authorization_code', code, redirect_uri: redirectUri });
      return t.access_token;
    },

    async account(userToken) {
      const res = await request(`${OAUTH}/userinfo`, {
        headers: { authorization: `Bearer ${userToken}` },
      });
      if (!res.ok) throw new BlizzardError('Compte Battle.net illisible', res.status);
      const info = z
        .object({ sub: z.string(), battletag: z.string().default('Joueur') })
        .parse(await res.json());
      return { id: info.sub, battletag: info.battletag };
    },

    async accountCharacters(userToken) {
      const body = await get('/profile/user/wow', 'profile-forever', userToken);
      if (!body) return { characters: [], complete: false };
      const { wow_accounts } = z
        .object({
          wow_accounts: z
            .array(z.object({ characters: z.array(z.unknown()).default([]) }))
            .default([]),
        })
        .parse(body);
      const entries = wow_accounts.flatMap((a) => a.characters);
      const readable = keepValid('personnage du compte', listedCharacter, entries);
      // Tout est illisible : le format a changé. Une liste vide dirait que le compte n'a personne.
      if (entries.length > 0 && readable.length === 0) {
        throw new BlizzardError('Liste de personnages au format inattendu', null);
      }
      const characters = await Promise.all(
        readable.map((c) => withGuild(toCharacter(c, c.playable_class, c.playable_race))),
      );
      return { characters, complete: entries.length > 0 && characters.length === entries.length };
    },

    async equipment(slug) {
      const body = await get(
        `/profile/wow/character/${encodeURIComponent(slug)}/equipment`,
        'profile-forever',
      );
      if (!body) return null;
      const { equipped_items } = z
        .object({ equipped_items: z.array(z.unknown()).default([]) })
        .parse(body);
      return Promise.all(
        keepValid('équipement', equipped, equipped_items).map(async (i): Promise<BlizzardItem> => {
          const [iconUrl, level] = await Promise.all([
            itemIcon(i.item.id),
            i.level?.value ?? itemLevel(i.item.id),
          ]);
          return {
            slot: i.slot.type,
            slotName: i.slot.name ?? i.slot.type,
            itemId: i.item.id,
            name: i.name ?? `Objet ${i.item.id}`,
            quality: i.quality?.type ?? 'COMMON',
            itemLevel: level,
            iconUrl,
            enchantments: (i.enchantments ?? []).flatMap(
              (e) => e.display_string?.replace(/^Enchanté\s*:\s*/, '') ?? [],
            ),
          };
        }),
      );
    },
  };
}
