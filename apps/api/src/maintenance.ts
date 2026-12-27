import { eq, lt } from 'drizzle-orm';
import type { BlizzardClient } from './blizzard/client.ts';
import type { Db } from './db/index.ts';
import { characters, sessions, users } from './db/schema.ts';

const DAY_MS = 86_400_000;
const REFRESH_AFTER_DAYS = 20;
/** Un jour de marge sous les 30 jours imposés par les conditions d'utilisation de l'API. */
const PURGE_AFTER_DAYS = 29;

/** Rafraîchit les personnages vieillissants, puis efface toute donnée Blizzard trop ancienne. */
export async function runMaintenance(db: Db, blizzard: BlizzardClient, now: Date) {
  const before = (days: number) => new Date(now.getTime() - days * DAY_MS);

  const aging = db
    .select({ id: characters.id, slug: characters.slug })
    .from(characters)
    .where(lt(characters.refreshedAt, before(REFRESH_AFTER_DAYS)))
    .all();
  for (const { id, slug } of aging) {
    const fresh = await blizzard.character(slug).catch(() => null);
    // Même identifiant exigé : un nom libéré peut avoir été repris par quelqu'un d'autre.
    if (fresh?.id === id) {
      db.update(characters)
        .set({ ...fresh, refreshedAt: now })
        .where(eq(characters.id, id))
        .run();
    }
  }

  db.delete(characters)
    .where(lt(characters.refreshedAt, before(PURGE_AFTER_DAYS)))
    .run();
  db.update(users)
    .set({ battletag: null })
    .where(lt(users.lastLoginAt, before(PURGE_AFTER_DAYS)))
    .run();
  db.delete(sessions).where(lt(sessions.expiresAt, now)).run();
}
