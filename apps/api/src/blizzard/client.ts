import { setTimeout as sleep } from 'node:timers/promises';
import {
  CLASSES,
  type Faction,
  type ItemDetails,
  type Profession,
  type Specialization,
  type Statistics,
} from '@frp/shared';
import { z } from 'zod';
import { professionName } from './professions.ts';

export interface BlizzardGuild {
  id: number;
  name: string;
  /** Adresse de la guilde, pour en lire les membres. */
  slug: string | null;
}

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
  guild?: BlizzardGuild | null;
  /** Dernière partie du joueur, dont date toute la fiche ; absente de la liste d'un compte. */
  lastPlayedAt?: Date | null;
}

/** Un personnage tel que le décrit la liste d'une guilde. */
export type GuildMember = Omit<
  BlizzardCharacter,
  'raceName' | 'rulesetName' | 'guild' | 'lastPlayedAt'
> & {
  /** 0 pour le GM, puis de haut en bas. Seule cette liste le donne, sans le nom du rang. */
  rank: number | null;
};

export interface GuildMemberList {
  members: GuildMember[];
  /** Même sens que dans `CharacterList`. */
  complete: boolean;
  /** Date de la liste : elle peut retarder sur la fiche d'un joueur, ou l'inverse. */
  asOf: Date;
}

export interface CharacterList {
  characters: BlizzardCharacter[];
  /** Faux si la liste est vide ou partiellement illisible : une absence ne prouve alors rien. */
  complete: boolean;
}

/** Une pièce d'équipement, telle que portée. */
export interface WornItem {
  slot: string;
  slotName: string;
  itemId: number;
  name: string;
  quality: string;
  /** Rarement donné ici : voir `item`. */
  itemLevel: number | null;
  enchantments: string[];
  details: ItemDetails;
}

export interface BlizzardSheet {
  equipment: WornItem[];
  /** null si Blizzard ne les a pas donnés cette fois, à ne pas confondre avec une liste vide. */
  specializations: Specialization[] | null;
  professions: Profession[] | null;
  statistics: Statistics | null;
}

/** Un objet, quel que soit son porteur ; null pour ce que Blizzard ne publie pas. */
export interface BlizzardItem {
  level: number | null;
  iconUrl: string | null;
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
  /** Équipement, spécialisations, métiers et statistiques ; null dans les mêmes cas que `character`. */
  sheet(slug: string): Promise<BlizzardSheet | null>;
  /** Tous les membres, même sans fiche. */
  guildMembers(slug: string): Promise<GuildMemberList | null>;
  item(id: number): Promise<BlizzardItem>;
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
/** Blizzard refuse au-delà de 100 requêtes par seconde : en envoyer deux fois moins. */
const MIN_GAP_MS = 20;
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
  guild: z.object({ id: z.number(), name: z.string(), slug: z.string().nullish() }).nullish(),
  last_login_timestamp: z.number().nullish(),
});
const guildMember = z.object({ character: listedCharacter, rank: z.number().int().nullish() });

const equipped = z.object({
  item: z.object({ id: z.number() }),
  slot: z.object({ type: z.string(), name: z.string().nullish() }),
  name: z.string().nullish(),
  quality: z.object({ type: z.string() }).nullish(),
  level: z.object({ value: z.number() }).nullish(),
  enchantments: z.array(z.object({ display_string: z.string().nullish() })).nullish(),
});

/** Un texte de Blizzard, déjà en français ; null s'il manque ou s'il est vide. */
const text = z
  .string()
  .nullish()
  .transform((value) => value?.trim() || null);
const label = z
  .object({ name: text })
  .nullish()
  .transform((value) => value?.name ?? null);
const display = z
  .object({ display_string: text })
  .nullish()
  .transform((value) => value?.display_string ?? null);

/** Ce que l'infobulle du jeu dit d'une pièce portée. Tout peut y manquer. */
const described = z.object({
  binding: label,
  unique_equipped: text,
  limit_category: text,
  inventory_type: label,
  item_subclass: label,
  is_subclass_hidden: z.boolean().nullish(),
  weapon: z.object({ damage: display, attack_speed: display, dps: display }).nullish(),
  armor: z.object({ display }).nullish(),
  stats: z
    .array(
      z.object({
        is_equip_bonus: z.boolean().nullish(),
        display: z
          .object({ display_string: text, color: z.object({ r: z.number() }).nullish() })
          .nullish(),
      }),
    )
    .nullish(),
  spells: z.array(z.object({ description: text })).nullish(),
  set: z
    .object({
      display_string: text,
      effects: z
        .array(z.object({ display_string: text, is_active: z.boolean().nullish() }))
        .nullish(),
    })
    .nullish(),
  requirements: z.object({ playable_classes: display, level: display }).nullish(),
});

const talents = z.object({
  specialization_groups: z
    .array(
      z.object({
        is_active: z.boolean().nullish(),
        specializations: z
          .array(
            z.object({
              specialization: z.object({ id: z.number() }),
              specialization_name: z.string().nullish(),
              spent_points: z.number().nullish(),
            }),
          )
          .nullish(),
      }),
    )
    .nullish(),
});

const learned = z
  .array(
    z.object({
      profession: named,
      tiers: z
        .array(z.object({ skill_points: z.number(), max_skill_points: z.number() }))
        .nullish(),
    }),
  )
  .nullish();
const professions = z.object({ primaries: learned, secondaries: learned });

/** `base` ne compte pas l'équipement, et déborde parfois sous l'effet d'un malus. */
const total = z.object({ effective: z.number() }).transform((value) => value.effective);
const percent = z.object({ value: z.number() }).transform(({ value }) => value);
/** Maîtrise, polyvalence et autres statistiques absentes de Forever, toujours nulles, n'y sont pas. */
const totals = z.object({
  health: z.number(),
  power: z.number(),
  power_type: named,
  strength: total,
  agility: total,
  stamina: total,
  intellect: total,
  spirit: total,
  armor: total,
  defense: total,
  dodge: percent,
  parry: percent,
  block: percent,
  main_hand_damage_min: z.number(),
  main_hand_damage_max: z.number(),
  off_hand_damage_min: z.number(),
  off_hand_damage_max: z.number(),
  attack_power: z.number(),
  melee_hit: percent,
  melee_crit: percent,
  melee_haste: percent,
  expertise: z.number(),
  ranged_damage_min: z.number(),
  ranged_damage_max: z.number(),
  ranged_attack_power: z.number(),
  ranged_hit: percent,
  ranged_crit: percent,
  ranged_haste: percent,
  spell_power: z.number(),
  spell_healing: z.number(),
  spell_penetration: z.number(),
  spell_hit: percent,
  spell_crit: percent,
  spell_haste: percent,
  mana_regen: z.number(),
  mana_regen_combat: z.number(),
  fire_resistance: total,
  nature_resistance: total,
  frost_resistance: total,
  shadow_resistance: total,
  arcane_resistance: total,
});
const MANA = 0;

const itemLevel = z.object({ level: z.number() });
const itemMedia = z.object({ assets: z.array(z.object({ key: z.string(), value: z.string() })) });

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
    className: cls.name ?? CLASSES[cls.id]?.name ?? 'Classe inconnue',
    raceName: race.name ?? 'Race inconnue',
    faction: c.faction,
    rulesetName: c.ruleset?.name ?? null,
  };
}

const present = (texts: (string | null | undefined)[]) => texts.flatMap((value) => value ?? []);

function toDetails(i: z.infer<typeof described>): ItemDetails {
  const { weapon, set, requirements } = i;
  return {
    restrictions: present([i.binding, i.unique_equipped, i.limit_category]),
    position: i.inventory_type,
    type: i.is_subclass_hidden ? null : i.item_subclass,
    weapon: weapon ? { damage: weapon.damage, speed: weapon.attack_speed, dps: weapon.dps } : null,
    armor: i.armor?.display ?? null,
    stats: (i.stats ?? []).flatMap(({ is_equip_bonus, display }) => {
      if (!display?.display_string) return [];
      // Vertes aussi en jeu, les résistances ne sont signalées que par cette couleur, sans rouge.
      const isBonus = is_equip_bonus || display.color?.r === 0;
      return { text: display.display_string, isBonus };
    }),
    effects: present((i.spells ?? []).map((spell) => spell.description)),
    set: set?.display_string
      ? {
          name: set.display_string,
          bonuses: (set.effects ?? []).flatMap(({ display_string, is_active }) =>
            display_string ? [{ text: display_string, isActive: is_active ?? false }] : [],
          ),
        }
      : null,
    requirements: present([requirements?.playable_classes, requirements?.level]),
  };
}

function toWornItem(i: z.infer<typeof equipped>, details: ItemDetails): WornItem {
  return {
    slot: i.slot.type,
    slotName: i.slot.name ?? i.slot.type,
    itemId: i.item.id,
    name: i.name ?? `Objet ${i.item.id}`,
    quality: i.quality?.type ?? 'COMMON',
    itemLevel: i.level?.value ?? null,
    enchantments: (i.enchantments ?? []).flatMap(
      (e) => e.display_string?.replace(/^Enchanté\s*:\s*/, '') ?? [],
    ),
    details,
  };
}

function toSpecializations(body: z.infer<typeof talents>): Specialization[] {
  const groups = body.specialization_groups ?? [];
  return groups.flatMap(({ is_active, specializations }) => {
    const trees = (specializations ?? [])
      .map((tree) => ({
        id: tree.specialization.id,
        name: tree.specialization_name ?? '?',
        points: tree.spent_points ?? 0,
      }))
      .filter((tree) => tree.points > 0)
      .sort((a, b) => b.points - a.points);
    return trees.length > 0 ? [{ isActive: is_active ?? groups.length === 1, trees }] : [];
  });
}

function toProfessions(body: z.infer<typeof professions>): Profession[] {
  const read = (list: z.infer<typeof learned>, isPrimary: boolean) =>
    (list ?? []).flatMap(({ profession, tiers }) => {
      const best = tiers?.toSorted((a, b) => b.skill_points - a.skill_points)[0];
      if (!best) return [];
      return [
        {
          name: professionName(profession.id, profession.name),
          level: best.skill_points,
          maxLevel: best.max_skill_points,
          isPrimary,
        },
      ];
    });
  return [...read(body.primaries, true), ...read(body.secondaries, false)];
}

/** Sans arme, Blizzard donne des dégâts à mains nues, qui ne varient pas. */
const toDamage = (min: number, max: number) => (max > min ? { min, max } : null);

function toStatistics(s: z.infer<typeof totals>): Statistics {
  const { health, strength, agility, stamina, intellect, spirit } = s;
  const { armor, defense, dodge, parry, block } = s;
  return {
    health,
    resource: { name: s.power_type.name ?? 'Ressource', max: s.power },
    strength,
    agility,
    stamina,
    intellect,
    spirit,
    armor,
    defense,
    dodge,
    parry,
    block,
    melee: {
      mainHand: toDamage(s.main_hand_damage_min, s.main_hand_damage_max),
      offHand: toDamage(s.off_hand_damage_min, s.off_hand_damage_max),
      attackPower: s.attack_power,
      hit: s.melee_hit,
      crit: s.melee_crit,
      haste: s.melee_haste,
      expertise: s.expertise,
    },
    ranged: {
      weapon: toDamage(s.ranged_damage_min, s.ranged_damage_max),
      attackPower: s.ranged_attack_power,
      hit: s.ranged_hit,
      crit: s.ranged_crit,
      haste: s.ranged_haste,
    },
    spells: {
      power: s.spell_power,
      healing: s.spell_healing,
      hit: s.spell_hit,
      crit: s.spell_crit,
      haste: s.spell_haste,
      penetration: s.spell_penetration,
    },
    manaRegen:
      s.power_type.id === MANA ? { resting: s.mana_regen, casting: s.mana_regen_combat } : null,
    resistances: {
      fire: s.fire_resistance,
      nature: s.nature_resistance,
      frost: s.frost_resistance,
      shadow: s.shadow_resistance,
      arcane: s.arcane_resistance,
    },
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
  let nextStartAt = 0;
  let appToken: { value: Promise<string>; expiresAt: number } | null = null;

  const warned = new Set<string>();
  /** Lit une réponse, ou null si elle manque ou si son format a changé. Seuls les noms des champs sont journalisés. */
  function read<T>(what: string, schema: z.ZodType<T>, body: unknown): T | null {
    if (body === null) return null;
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
      const start = Math.max(now(), nextStartAt);
      nextStartAt = start + MIN_GAP_MS;
      if (start > now()) await wait(start - now());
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
  async function ask(
    path: string,
    kind: 'profile-forever' | 'static-forever',
    userToken?: string,
  ): Promise<Response | null> {
    const url = `${api}${path}?namespace=${kind}-${region}&locale=fr_FR`;
    const bearer = userToken ?? (await getAppToken());
    const send = () => request(url, { headers: { authorization: `Bearer ${bearer}` } });
    let res = await send();
    for (const delay of RETRY_AFTER_MS) {
      if (res.status !== 429) break;
      await wait(delay);
      res = await send();
    }
    if (res.status === 404) return null;
    if (!res.ok) throw new BlizzardError(`Réponse ${res.status} de l'API Blizzard`, res.status);
    return res;
  }

  const get = async (...args: Parameters<typeof ask>): Promise<unknown | null> =>
    (await ask(...args))?.json() ?? null;

  async function character(slug: string): Promise<BlizzardCharacter | null> {
    const body = await get(`/profile/wow/character/${encodeURIComponent(slug)}`, 'profile-forever');
    if (!body) return null;
    const profile = read('fiche de personnage', profileCharacter, body);
    if (!profile) throw new BlizzardError('Fiche personnage au format inattendu', null);
    const { character_class, race, guild, last_login_timestamp } = profile;
    return {
      ...toCharacter(profile, character_class, race),
      guild: guild ? { id: guild.id, name: guild.name, slug: guild.slug ?? null } : null,
      lastPlayedAt: last_login_timestamp ? new Date(last_login_timestamp) : null,
    };
  }

  /**
   * Complète un personnage par sa guilde, lue sur sa fiche. Une panne la laisse inconnue, comme une
   * fiche introuvable : l'API répond parfois 404 à tort, et le joueur perdrait ses raids de guilde.
   */
  async function withGuild(listed: BlizzardCharacter): Promise<BlizzardCharacter> {
    const profile = await character(listed.slug).catch(() => null);
    return profile
      ? { ...listed, guild: profile.guild, lastPlayedAt: profile.lastPlayedAt }
      : listed;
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

    async sheet(slug) {
      const part = (name: string) =>
        get(`/profile/wow/character/${encodeURIComponent(slug)}/${name}`, 'profile-forever');
      // Seul l'équipement est indispensable : le reste, illisible ou en panne, manque pour cette fois.
      const [worn, specialized, trained, totalled] = await Promise.all([
        part('equipment'),
        part('specializations').catch(() => null),
        part('professions').catch(() => null),
        part('statistics').catch(() => null),
      ]);
      if (!worn) return null;
      const list = z.object({ equipped_items: z.array(z.unknown()).default([]) }).parse(worn);
      const talented = read('spécialisations', talents, specialized);
      const skilled = read('métiers', professions, trained);
      const statistics = read('statistiques', totals, totalled);
      return {
        equipment: list.equipped_items.flatMap((entry) => {
          const piece = read('équipement', equipped, entry);
          if (!piece) return [];
          // Lus à part : des détails au format inattendu ne doivent pas faire disparaître la pièce.
          const details = read("détails d'une pièce", described, entry) ?? described.parse({});
          return toWornItem(piece, toDetails(details));
        }),
        specializations: talented && toSpecializations(talented),
        professions: skilled && toProfessions(skilled),
        statistics: statistics && toStatistics(statistics),
      };
    },

    async guildMembers(slug) {
      const path = `/data/wow/guild/${encodeURIComponent(slug)}/roster`;
      const res = await ask(path, 'profile-forever');
      if (!res) return null;
      const asOf = Date.parse(res.headers.get('last-modified') ?? '');
      const { members } = z
        .object({ members: z.array(z.unknown()).default([]) })
        .parse(await res.json());
      const readable = keepValid('membre de guilde', guildMember, members);
      return {
        members: readable.map(({ character: c, rank }) => {
          const {
            raceName: _,
            rulesetName: __,
            ...member
          } = toCharacter(c, c.playable_class, c.playable_race);
          return { ...member, rank: rank ?? null };
        }),
        complete: members.length > 0 && readable.length === members.length,
        asOf: new Date(Number.isNaN(asOf) ? now() : asOf),
      };
    },

    /** Forever ne décrit qu'une partie de ses objets. */
    async item(id) {
      const [body, media] = await Promise.all([
        get(`/data/wow/item/${id}`, 'static-forever'),
        get(`/data/wow/media/item/${id}`, 'static-forever'),
      ]);
      const icon = read('icône', itemMedia, media)?.assets.find((a) => a.key === 'icon');
      return { level: read('objet', itemLevel, body)?.level ?? null, iconUrl: icon?.value ?? null };
    },
  };
}
