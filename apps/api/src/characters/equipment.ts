import type { Equipment } from '@frp/shared';
import type { BlizzardClient, BlizzardItem } from '../blizzard/client.ts';
import { AppError } from '../errors.ts';

const CACHE_MS = 15 * 60_000;
/** Emplacements sans valeur de combat, exclus de la moyenne. */
const UNCOUNTED_SLOTS = new Set(['SHIRT', 'TABARD', 'AMMO']);

export const equipmentUnavailable = () =>
  new AppError(404, 'equipment_unavailable', "L'équipement de ce personnage n'est pas disponible");

function toEquipment(items: BlizzardItem[], fetchedAt: Date): Equipment {
  const counted = items.filter((i) => !UNCOUNTED_SLOTS.has(i.slot));
  const levels = counted.flatMap((i) => i.itemLevel ?? []);
  return {
    items,
    averageItemLevel: levels.length ? levels.reduce((a, b) => a + b) / levels.length : null,
    knownItemLevels: levels.length,
    countedItems: counted.length,
    fetchedAt: fetchedAt.toISOString(),
  };
}

/** Lecture de l'équipement d'un personnage, gardé 15 minutes pour ménager l'API Blizzard. */
export function createEquipmentReader(blizzard: BlizzardClient, now: () => Date) {
  const cache = new Map<string, { value: Equipment; expiresAt: number }>();

  return async (slug: string): Promise<Equipment> => {
    for (const [key, { expiresAt }] of cache) {
      if (expiresAt <= now().getTime()) cache.delete(key);
    }
    const hit = cache.get(slug);
    if (hit) return hit.value;

    let items: BlizzardItem[] | null;
    try {
      items = await blizzard.equipment(slug);
    } catch (cause) {
      const message = 'Battle.net ne répond pas, réessaie dans un instant';
      throw new AppError(502, 'blizzard_unavailable', message, { cause });
    }
    // Ni échec ni absence en cache : l'API Blizzard répond parfois 404 à tort.
    if (!items) throw equipmentUnavailable();
    const value = toEquipment(items, now());
    cache.set(slug, { value, expiresAt: now().getTime() + CACHE_MS });
    return value;
  };
}
