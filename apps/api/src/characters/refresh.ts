import { eq } from 'drizzle-orm';
import type { BlizzardClient } from '../blizzard/client.ts';
import type { Db, DbOrTx } from '../db/index.ts';
import { characters, sheets, users } from '../db/schema.ts';
import { loadItems } from './gear.ts';
import { type CharacterRow, saveCharacter } from './store.ts';

export interface RefreshDeps {
  db: Db;
  blizzard: BlizzardClient;
  now: () => Date;
}

/**
 * Vrai si son joueur s'est connecté depuis cette vérification de sa fiche. « Actualiser depuis
 * Battle.net » n'est rien d'autre, et promet de tout relire.
 */
export function isRefreshAsked(db: DbOrTx, characterId: number, checkedAt: Date): boolean {
  const player = db
    .select({ lastLoginAt: users.lastLoginAt })
    .from(users)
    .innerJoin(characters, eq(characters.userId, users.id))
    .where(eq(characters.id, characterId))
    .get();
  return !!player && checkedAt < player.lastLoginAt;
}

/**
 * Met un personnage à jour depuis Blizzard. Sa fiche détaillée n'est relue que s'il a rejoué depuis,
 * s'il en manquait une partie ou si son joueur le demande : rien n'y change autrement. Faux s'il est introuvable ; ses dernières
 * données connues restent.
 */
export async function refreshCharacter(
  { db, blizzard, now }: RefreshDeps,
  { id, slug }: Pick<CharacterRow, 'id' | 'slug'>,
): Promise<boolean> {
  const fresh = await blizzard.character(slug);
  // Même identifiant exigé : un nom libéré peut avoir été repris par quelqu'un d'autre.
  if (fresh?.id !== id) return false;
  saveCharacter(db, fresh, now());

  const known = db.select().from(sheets).where(eq(sheets.characterId, id)).get();
  const lastPlayedAt = fresh.lastPlayedAt ?? null;
  const upToDate =
    known?.complete &&
    lastPlayedAt &&
    known.lastPlayedAt?.getTime() === lastPlayedAt.getTime() &&
    !isRefreshAsked(db, id, known.checkedAt);
  if (upToDate) {
    await loadItems(db, blizzard, known.equipment, now());
    db.update(sheets).set({ checkedAt: now() }).where(eq(sheets.characterId, id)).run();
    return true;
  }
  const sheet = await blizzard.sheet(slug);
  if (!sheet) return true;
  await loadItems(db, blizzard, sheet.equipment, now());
  const { equipment, specializations, professions, statistics } = sheet;
  const values = {
    equipment,
    specializations: specializations ?? known?.specializations ?? [],
    professions: professions ?? known?.professions ?? [],
    statistics: statistics ?? known?.statistics ?? null,
    complete: specializations !== null && professions !== null && statistics !== null,
    lastPlayedAt,
    checkedAt: now(),
  };
  db.insert(sheets)
    .values({ characterId: id, ...values })
    .onConflictDoUpdate({ target: sheets.characterId, set: values })
    .run();
  return true;
}
