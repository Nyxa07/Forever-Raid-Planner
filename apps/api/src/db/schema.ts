import type { Attendance, Faction, InstanceId, RaidStatus, Role } from '@frp/shared';
import { sql } from 'drizzle-orm';
import { index, integer, primaryKey, sqliteTable, text, unique } from 'drizzle-orm/sqlite-core';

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

/** Données Blizzard : rafraîchies ou supprimées avant 30 jours (conditions d'utilisation de l'API). */
export const characters = sqliteTable(
  'characters',
  {
    id: integer('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    surname: text('surname').notNull(),
    slug: text('slug').notNull(),
    level: integer('level').notNull(),
    classId: integer('class_id').notNull(),
    className: text('class_name').notNull(),
    raceName: text('race_name').notNull(),
    faction: text('faction').$type<Faction>().notNull(),
    rulesetName: text('ruleset_name'),
    guildId: integer('guild_id'),
    guildName: text('guild_name'),
    refreshedAt: timestamp('refreshed_at').notNull(),
  },
  (t) => [index('characters_user_idx').on(t.userId)],
);

export const raids = sqliteTable('raids', {
  /** Aléatoire : connaître le lien donne accès au raid. */
  id: text('id').primaryKey(),
  ownerId: integer('owner_id')
    .notNull()
    .references(() => users.id),
  title: text('title').notNull(),
  instance: text('instance').$type<InstanceId>().notNull(),
  startsAt: timestamp('starts_at').notNull(),
  groupSize: integer('group_size').notNull(),
  description: text('description').notNull().default(''),
  /** Guilde à laquelle le raid est réservé. Son nom se lit sur les personnages qui en font partie. */
  guildId: integer('guild_id'),
  status: text('status').$type<RaidStatus>().notNull().default('open'),
  rosterPublished: integer('roster_published', { mode: 'boolean' }).notNull().default(false),
  rosterVersion: integer('roster_version').notNull().default(0),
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
    role: text('role').$type<Role>().notNull(),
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
