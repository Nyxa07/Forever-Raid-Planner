import { MIN_SHEET_LEVEL } from '@frp/shared';
import { and, eq, exists, inArray, isNotNull, isNull, lt, or } from 'drizzle-orm';
import { BlizzardError, type GuildMemberList } from '../blizzard/client.ts';
import { type RefreshDeps, refreshCharacter } from '../characters/refresh.ts';
import { type GuildRow, importMembers } from '../characters/store.ts';
import type { Db, DbOrTx } from '../db/index.ts';
import { characters, guilds } from '../db/schema.ts';
import { guildRightsOf } from './rights.ts';

/** Autant d'échecs de suite : Blizzard est en panne, inutile d'insister. */
const MAX_FAILURES = 5;

export interface SyncDeps extends RefreshDeps {
  /** Prévenu de chaque échec, qui n'arrête pas les autres lectures. */
  onError: (err: unknown) => void;
}

/** Guildes en cours de lecture ou en attente de l'être. En mémoire : un arrêt de l'app les libère. */
const syncing = new WeakMap<object, Set<number>>();
export const isSyncing = (db: DbOrTx, guildId: number) => !!syncing.get(db)?.has(guildId);

/** Une guilde n'est suivie que si l'un de ses membres utilise l'app. */
export const hasAppUser = (db: Db) =>
  exists(
    db
      .select({ id: characters.id })
      .from(characters)
      .where(and(eq(characters.guildId, guilds.id), isNotNull(characters.userId))),
  );

/**
 * Lit les membres et les fiches des guildes suivies : celles jamais lues jusqu'au bout, et celles lues
 * avant `readBefore`. L'une après l'autre, pour laisser passer les demandes des visiteurs.
 */
export async function syncGuilds(deps: SyncDeps, readBefore?: Date): Promise<void> {
  const { db, now, onError } = deps;
  const claimed = syncing.get(db) ?? new Set();
  syncing.set(db, claimed);
  const due = db
    .select()
    .from(guilds)
    .where(
      and(
        isNotNull(guilds.slug),
        or(isNull(guilds.syncedAt), readBefore && lt(guilds.syncedAt, readBefore)),
        hasAppUser(db),
      ),
    )
    .all()
    .filter(({ id }) => !claimed.has(id));
  for (const { id } of due) claimed.add(id);
  for (const guild of due) {
    try {
      await syncGuild(deps, guild);
      db.update(guilds).set({ syncedAt: now() }).where(eq(guilds.id, guild.id)).run();
    } catch (err) {
      onError(err);
    } finally {
      claimed.delete(guild.id);
    }
  }
}

/**
 * Relit la liste des membres des guildes d'un utilisateur, sans leurs fiches : elle seule donne son
 * rang, dont dépendent ses droits.
 */
export async function refreshRanks(deps: SyncDeps, userId: number): Promise<void> {
  const mine = deps.db
    .select()
    .from(guilds)
    .where(
      and(inArray(guilds.id, [...guildRightsOf(deps.db, userId).keys()]), isNotNull(guilds.slug)),
    )
    .all();
  await Promise.all(mine.map((guild) => readMembers(deps, guild).catch(deps.onError)));
}

async function readMembers(deps: SyncDeps, { id, slug }: GuildRow): Promise<GuildMemberList> {
  const list = await deps.blizzard.guildMembers(slug ?? '');
  if (!list) throw new BlizzardError('Guilde introuvable', 404);
  importMembers(deps.db, id, list, deps.now());
  return list;
}

async function syncGuild(deps: SyncDeps, guild: GuildRow) {
  const list = await readMembers(deps, guild);
  const withSheet = list.members.filter(({ level }) => level >= MIN_SHEET_LEVEL);
  let failures = 0;
  for (const member of withSheet) {
    try {
      await refreshCharacter(deps, member);
      failures = 0;
    } catch (err) {
      // Lever laisse la guilde non lue : elle sera reprise.
      if (++failures === Math.min(MAX_FAILURES, withSheet.length)) throw err;
      deps.onError(err);
    }
  }
}
