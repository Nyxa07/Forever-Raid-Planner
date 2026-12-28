import { eq, isNull, lt, or } from 'drizzle-orm';
import type { BlizzardClient } from './blizzard/client.ts';
import { RETENTION_DAYS } from './blizzard/retention.ts';
import type { Db } from './db/index.ts';
import { characters, sessions, users } from './db/schema.ts';

const DAY_MS = 86_400_000;
/** Moins d'un jour : chaque passage quotidien relit tout, et suit ainsi les changements de guilde. */
const REFRESH_AFTER_DAYS = 0.5;

/** Rafraîchit les personnages, puis efface toute donnée Blizzard trop ancienne. */
export async function runMaintenance(
  db: Db,
  blizzard: BlizzardClient,
  now: Date,
  onRefreshError: (err: unknown) => void,
) {
  const before = (days: number) => new Date(now.getTime() - days * DAY_MS);

  const aging = db
    .select({ id: characters.id, slug: characters.slug })
    .from(characters)
    // Une guilde inconnue a pu ne pas être lue à la connexion : ne pas attendre pour la relire.
    .where(or(lt(characters.refreshedAt, before(REFRESH_AFTER_DAYS)), isNull(characters.guildId)))
    .all();
  for (const { id, slug } of aging) {
    const fresh = await blizzard.character(slug).catch((err) => {
      onRefreshError(err);
      return null;
    });
    // Même identifiant exigé : un nom libéré peut avoir été repris par quelqu'un d'autre.
    if (fresh?.id === id) {
      db.update(characters)
        .set({ ...fresh, refreshedAt: now })
        .where(eq(characters.id, id))
        .run();
    }
  }

  db.delete(characters)
    .where(lt(characters.refreshedAt, before(RETENTION_DAYS)))
    .run();
  db.update(users)
    .set({ battletag: null })
    .where(lt(users.lastLoginAt, before(RETENTION_DAYS)))
    .run();
  db.delete(sessions).where(lt(sessions.expiresAt, now)).run();
}
