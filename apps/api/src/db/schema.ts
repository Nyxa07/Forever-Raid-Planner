import type {
  Attendance,
  Faction,
  InstanceId,
  Profession,
  RaidStatus,
  SpecId,
  Specialization,
  Statistics,
} from '@frp/shared';
import { sql } from 'drizzle-orm';
import { index, integer, primaryKey, sqliteTable, text, unique } from 'drizzle-orm/sqlite-core';
import type { WornItem } from '../blizzard/client.ts';

const timestamp = (name: string) => integer(name, { mode: 'timestamp_ms' });

export const users = sqliteTable('users', {
  id: integer('id').primaryKey(),
  /** Identifiant de compte renvoyé par Battle.net. */
  bnetId: text('bnet_id').notNull().unique(),
  /** Donnée Blizzard : effacée après `RETENTION_DAYS` sans connexion. */
  battletag: text('battletag'),
  lastLoginAt: timestamp('last_login_at').notNull(),
});

export const sessions = sqliteTable('sessions', {
  /** SHA-256 du jeton : la base seule ne permet pas d'usurper une session. */
  tokenHash: text('token_hash').primaryKey(),
  userId: integer('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  expiresAt: timestamp('expires_at').notNull(),
});

export const guilds = sqliteTable('guilds', {
  id: integer('id').primaryKey(),
  name: text('name').notNull(),
  /** Adresse de la guilde chez Blizzard ; null tant qu'aucune fiche de membre ne l'a donnée. */
  slug: text('slug'),
  /** Dernière lecture complète de ses membres et de leurs fiches. */
  syncedAt: timestamp('synced_at'),
});

/**
 * Droits choisis par une guilde ; sans ligne, ceux par défaut. Hors de `guilds`, qui est une donnée
 * Blizzard : perdre une guilde de vue ne doit pas effacer ses choix.
 */
export const guildSettings = sqliteTable('guild_settings', {
  guildId: integer('guild_id').primaryKey(),
  /** Dernier rang qui peut créer un raid de guilde ; null pour tous les membres. */
  raidRank: integer('raid_rank'),
  /** Dernier rang qui peut changer ces réglages. */
  settingsRank: integer('settings_rank').notNull(),
});

/**
 * Webhook du channel Discord où une guilde publie ses raids. Son jeton est secret, donc à part de
 * `guildSettings`, que tous les membres lisent.
 */
export const guildWebhooks = sqliteTable('guild_webhooks', {
  guildId: integer('guild_id').primaryKey(),
  webhookId: text('webhook_id').notNull(),
  token: text('token').notNull(),
});

/** Données Blizzard : rafraîchies ou supprimées avant 30 jours (conditions d'utilisation de l'API). */
export const characters = sqliteTable(
  'characters',
  {
    id: integer('id').primaryKey(),
    /** null pour un membre de guilde dont le joueur n'utilise pas l'app. */
    userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    surname: text('surname').notNull(),
    slug: text('slug').notNull(),
    level: integer('level').notNull(),
    classId: integer('class_id').notNull(),
    className: text('class_name').notNull(),
    raceName: text('race_name').notNull(),
    faction: text('faction').$type<Faction>().notNull(),
    rulesetName: text('ruleset_name'),
    guildId: integer('guild_id').references(() => guilds.id),
    /** Rang dans cette guilde, 0 pour le GM ; null tant que la liste de ses membres ne l'a pas donné. */
    guildRank: integer('guild_rank'),
    /** Date de l'information sur la guilde : une plus ancienne ne la remplace pas. */
    guildAsOf: timestamp('guild_as_of'),
    refreshedAt: timestamp('refreshed_at').notNull(),
  },
  (t) => [index('characters_user_idx').on(t.userId), index('characters_guild_idx').on(t.guildId)],
);

/**
 * Équipement, spécialisations, métiers et statistiques d'un personnage. Changer la forme d'une de ces
 * colonnes, ou ce que l'app y lit, demande une migration qui vide la table et remet `guilds.synced_at` à
 * NULL : tout sera relu.
 */
export const sheets = sqliteTable('sheets', {
  characterId: integer('character_id')
    .primaryKey()
    .references(() => characters.id, { onDelete: 'cascade' }),
  equipment: text('equipment', { mode: 'json' }).$type<WornItem[]>().notNull(),
  specializations: text('specializations', { mode: 'json' }).$type<Specialization[]>().notNull(),
  professions: text('professions', { mode: 'json' }).$type<Profession[]>().notNull(),
  /** null tant que Blizzard ne les a pas données, et jusqu'à la prochaine partie pour une fiche plus ancienne. */
  statistics: text('statistics', { mode: 'json' }).$type<Statistics>(),
  /** Faux si Blizzard n'a pas donné une des parties : la fiche est à relire. */
  complete: integer('complete', { mode: 'boolean' }).notNull(),
  /** Dernière partie du joueur : tant qu'elle ne change pas, la fiche est à jour. */
  lastPlayedAt: timestamp('last_played_at'),
  /** Dernière fois que Blizzard a confirmé la fiche, relue ou inchangée. */
  checkedAt: timestamp('checked_at').notNull(),
});

/** Ce que l'équipement d'un personnage ne dit pas de ses objets. Commun à tous les personnages. */
export const items = sqliteTable('items', {
  id: integer('id').primaryKey(),
  /** null quand Blizzard ne le publie pas : voir alors `itemLevels`. */
  level: integer('level'),
  iconUrl: text('icon_url'),
  readAt: timestamp('read_at').notNull(),
});

/** Niveaux de tous les objets, d'après WoWSims. */
export const itemLevels = sqliteTable('item_levels', {
  itemId: integer('item_id').primaryKey(),
  level: integer('level').notNull(),
  readAt: timestamp('read_at').notNull(),
});

export const raids = sqliteTable('raids', {
  /** Aléatoire : connaître le lien donne accès au raid. */
  id: text('id').primaryKey(),
  ownerId: integer('owner_id')
    .notNull()
    .references(() => users.id),
  title: text('title').notNull(),
  instance: text('instance').$type<InstanceId>().notNull(),
  startsAt: timestamp('starts_at').notNull(),
  raidSize: integer('raid_size').notNull(),
  description: text('description').notNull().default(''),
  /** Guilde à laquelle le raid est réservé. Elle peut ne plus être dans `guilds`. */
  guildId: integer('guild_id'),
  status: text('status').$type<RaidStatus>().notNull().default('open'),
  rosterPublished: integer('roster_published', { mode: 'boolean' }).notNull().default(false),
  rosterVersion: integer('roster_version').notNull().default(0),
  /** Dernier message publié sur Discord, et par quel webhook : il ne compte que pour celui-là. */
  discordPostedAt: timestamp('discord_posted_at'),
  discordPostedTo: text('discord_posted_to'),
  createdAt: timestamp('created_at').notNull().default(sql`(unixepoch() * 1000)`),
});

/** Gestionnaires nommés, en plus du propriétaire du raid. */
export const raidManagers = sqliteTable(
  'raid_managers',
  {
    raidId: text('raid_id')
      .notNull()
      .references(() => raids.id, { onDelete: 'cascade' }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.raidId, t.userId] })],
);

export const signups = sqliteTable(
  'signups',
  {
    id: integer('id').primaryKey(),
    raidId: text('raid_id')
      .notNull()
      .references(() => raids.id, { onDelete: 'cascade' }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    characterId: integer('character_id').references(() => characters.id, { onDelete: 'set null' }),
    spec: text('spec').$type<SpecId>().notNull(),
    attendance: text('attendance').$type<Attendance>().notNull(),
    comment: text('comment').notNull().default(''),
    updatedAt: timestamp('updated_at').notNull(),
  },
  (t) => [unique('signups_raid_user').on(t.raidId, t.userId)],
);

export const groups = sqliteTable(
  'groups',
  {
    id: integer('id').primaryKey(),
    raidId: text('raid_id')
      .notNull()
      .references(() => raids.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    position: integer('position').notNull(),
  },
  (t) => [index('groups_raid_idx').on(t.raidId)],
);

/** Place d'un inscrit : un groupe, ou remplaçant si `groupId` est null. Sans ligne, il est à placer. */
export const groupMembers = sqliteTable('group_members', {
  signupId: integer('signup_id')
    .primaryKey()
    .references(() => signups.id, { onDelete: 'cascade' }),
  groupId: integer('group_id').references(() => groups.id, { onDelete: 'cascade' }),
  position: integer('position').notNull(),
});

/**
 * Journal des réponses, en ajout seul : `signups` ne garde que la dernière. Ni commentaire, ni
 * personnage, qui est une donnée Blizzard. Voir `raids/history.ts`, comme pour les tables suivantes.
 */
export const signupLog = sqliteTable(
  'signup_log',
  {
    id: integer('id').primaryKey(),
    raidId: text('raid_id')
      .notNull()
      .references(() => raids.id, { onDelete: 'cascade' }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** null quand le joueur retire son inscription, comme `spec`. */
    attendance: text('attendance').$type<Attendance>(),
    spec: text('spec').$type<SpecId>(),
    at: timestamp('at').notNull(),
  },
  (t) => [index('signup_log_raid_user_idx').on(t.raidId, t.userId)],
);

/** Journal des raids, en ajout seul : leur état après chaque changement de date, statut ou publication. */
export const raidLog = sqliteTable(
  'raid_log',
  {
    id: integer('id').primaryKey(),
    raidId: text('raid_id')
      .notNull()
      .references(() => raids.id, { onDelete: 'cascade' }),
    startsAt: timestamp('starts_at').notNull(),
    status: text('status').$type<RaidStatus>().notNull(),
    rosterPublished: integer('roster_published', { mode: 'boolean' }).notNull(),
    at: timestamp('at').notNull(),
  },
  (t) => [index('raid_log_raid_idx').on(t.raidId)],
);

/**
 * Un raid tel qu'il était à son heure, sauf s'il était annulé. C'est ce qui était prévu, pas qui est
 * venu. Un raid déplacé après son heure en a une par date.
 */
export const raidRuns = sqliteTable(
  'raid_runs',
  {
    id: integer('id').primaryKey(),
    raidId: text('raid_id')
      .notNull()
      .references(() => raids.id, { onDelete: 'cascade' }),
    startsAt: timestamp('starts_at').notNull(),
    instance: text('instance').$type<InstanceId>().notNull(),
    raidSize: integer('raid_size').notNull(),
    guildId: integer('guild_id'),
    rosterPublished: integer('roster_published', { mode: 'boolean' }).notNull(),
  },
  (t) => [unique('raid_runs_raid_start').on(t.raidId, t.startsAt)],
);

/** Tous les inscrits à l'heure du raid, absents compris. */
export const raidRunPlayers = sqliteTable(
  'raid_run_players',
  {
    runId: integer('run_id')
      .notNull()
      .references(() => raidRuns.id, { onDelete: 'cascade' }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** Un simple lien : null une fois les données Blizzard du personnage effacées. */
    characterId: integer('character_id').references(() => characters.id, { onDelete: 'set null' }),
    spec: text('spec').$type<SpecId>().notNull(),
    attendance: text('attendance').$type<Attendance>().notNull(),
    placement: text('placement').$type<'group' | 'bench' | 'unplaced'>().notNull(),
    /** Rang du groupe, à partir de 0 ; null hors d'un groupe. */
    groupPosition: integer('group_position'),
  },
  (t) => [primaryKey({ columns: [t.runId, t.userId] })],
);
