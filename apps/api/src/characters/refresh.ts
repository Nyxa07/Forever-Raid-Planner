import { eq } from 'drizzle-orm';
import type { BlizzardClient } from '../blizzard/client.ts';
import type { Db } from '../db/index.ts';
import { sheets } from '../db/schema.ts';
import { loadItems } from './gear.ts';
import { type CharacterRow, saveCharacter } from './store.ts';

export interface RefreshDeps {
  db: Db;
  blizzard: BlizzardClient;
  now: () => Date;
}

/**
 * Met un personnage à jour depuis Blizzard. Sa fiche détaillée n'est relue que s'il a rejoué depuis,
 * ou s'il en manquait une partie : rien n'y change autrement. Faux s'il est introuvable ; ses dernières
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
    known?.complete && lastPlayedAt && known.lastPlayedAt?.getTime() === lastPlayedAt.getTime();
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
