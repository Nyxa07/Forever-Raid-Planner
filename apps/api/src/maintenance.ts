import { and, eq, isNotNull, isNull, lt, notExists, notInArray, or } from 'drizzle-orm';
import { RETENTION_DAYS } from './blizzard/retention.ts';
import { refreshItemLevels } from './characters/gear.ts';
import { refreshCharacter } from './characters/refresh.ts';
import { characters, guilds, sessions, sheets, users } from './db/schema.ts';
import { hasAppUser, type SyncDeps, syncGuilds } from './guilds/sync.ts';
import { copyStartedRaids, purgeLogs } from './raids/history.ts';
import type { ItemLevels } from './wowsims.ts';

const DAY_MS = 86_400_000;
/** Moins d'un jour : chaque passage quotidien relit tout, et suit ainsi les changements de guilde. */
const REFRESH_AFTER_DAYS = 0.5;

interface MaintenanceDeps extends SyncDeps {
  fetchItemLevels: () => Promise<ItemLevels>;
}

/**
 * Copie les raids commencés, rafraîchit les niveaux d'objets, les guildes et les personnages, puis
 * efface les journaux et toute donnée Blizzard trop anciens.
 */
export async function runMaintenance(deps: MaintenanceDeps) {
  const { db, fetchItemLevels, now, onError } = deps;
  const daysAgo = (days: number) => new Date(now().getTime() - days * DAY_MS);
  db.transaction((tx) => copyStartedRaids(tx, now()));
  purgeLogs(db, now());
  await refreshItemLevels(db, fetchItemLevels, daysAgo(REFRESH_AFTER_DAYS), now).catch(onError);
  await syncGuilds(deps, daysAgo(REFRESH_AFTER_DAYS));
  await refreshPlayers(deps, daysAgo(REFRESH_AFTER_DAYS));
  // Celles que les fiches viennent de faire découvrir.
  await syncGuilds(deps);
  purge(deps, daysAgo(RETENTION_DAYS));
}

/** Relit les personnages des utilisateurs que la lecture des guildes n'a pas déjà relus. */
async function refreshPlayers(deps: SyncDeps, readBefore: Date) {
  const aging = deps.db
    .select({ id: characters.id, slug: characters.slug })
    .from(characters)
    .leftJoin(guilds, eq(guilds.id, characters.guildId))
    .where(
      and(
        isNotNull(characters.userId),
        // Une guilde ou son adresse inconnue a pu ne pas être lue : ne pas attendre pour la relire.
        or(lt(characters.refreshedAt, readBefore), isNull(guilds.slug)),
      ),
    )
    .all();
  for (const character of aging) await refreshCharacter(deps, character).catch(deps.onError);
}

function purge({ db, now }: SyncDeps, keepAfter: Date) {
  const followed = db.select({ id: guilds.id }).from(guilds).where(hasAppUser(db));
  db.delete(characters)
    .where(
      or(
        lt(characters.refreshedAt, keepAfter),
        // Membres d'une guilde que plus aucun utilisateur ne suit.
        and(
          isNull(characters.userId),
          or(isNull(characters.guildId), notInArray(characters.guildId, followed)),
        ),
      ),
    )
    .run();
  db.delete(sheets).where(lt(sheets.checkedAt, keepAfter)).run();
  db.delete(guilds)
    .where(notExists(db.select().from(characters).where(eq(characters.guildId, guilds.id))))
    .run();
  db.update(users).set({ battletag: null }).where(lt(users.lastLoginAt, keepAfter)).run();
  db.delete(sessions).where(lt(sessions.expiresAt, now())).run();
}
