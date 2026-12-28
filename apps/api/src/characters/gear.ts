import type { Equipment } from '@frp/shared';
import { inArray, sql } from 'drizzle-orm';
import type { BlizzardClient, BlizzardItem, WornItem } from '../blizzard/client.ts';
import type { DbOrTx } from '../db/index.ts';
import { items } from '../db/schema.ts';

/** Emplacements sans valeur de combat, exclus de la moyenne. */
const UNCOUNTED_SLOTS = new Set(['SHIRT', 'TABARD', 'AMMO']);
const EPIC_OR_BETTER = new Set(['EPIC', 'LEGENDARY']);
/** Blizzard peut finir par publier ce qui manque à un objet : le redemander de temps en temps. */
const RETRY_INCOMPLETE_MS = 7 * 86_400_000;

type KnownItems = Map<number, BlizzardItem>;

export function findItems(db: DbOrTx, worn: WornItem[]): KnownItems {
  const ids = [...new Set(worn.map((piece) => piece.itemId))];
  const rows = db.select().from(items).where(inArray(items.id, ids)).all();
  return new Map(rows.map((row) => [row.id, row]));
}

/** Demande à Blizzard les seuls objets encore jamais vus, ou restés incomplets depuis longtemps. */
export async function loadItems(
  db: DbOrTx,
  blizzard: BlizzardClient,
  worn: WornItem[],
  now: Date,
): Promise<void> {
  const retryBefore = now.getTime() - RETRY_INCOMPLETE_MS;
  const ids = [...new Set(worn.map((piece) => piece.itemId))];
  const settled = new Set(
    db
      .select()
      .from(items)
      .where(inArray(items.id, ids))
      .all()
      .filter((i) => (i.level !== null && i.iconUrl) || i.readAt.getTime() > retryBefore)
      .map((i) => i.id),
  );
  await Promise.all(
    ids
      .filter((id) => !settled.has(id))
      .map(async (id) => {
        // Une panne vaut « inconnu » pour cette fois : l'objet sera redemandé à la prochaine lecture.
        const item = await blizzard.item(id).catch(() => null);
        if (!item) return;
        db.insert(items)
          .values({ id, ...item, readAt: now })
          .onConflictDoUpdate({
            target: items.id,
            set: {
              level: sql`coalesce(excluded.level, ${items.level})`,
              iconUrl: sql`coalesce(excluded.icon_url, ${items.iconUrl})`,
              readAt: now,
            },
          })
          .run();
      }),
  );
}

export function toEquipment(worn: WornItem[], known: KnownItems): Equipment {
  const pieces = worn.map((piece) => {
    const item = known.get(piece.itemId);
    return {
      ...piece,
      itemLevel: piece.itemLevel ?? item?.level ?? null,
      iconUrl: item?.iconUrl ?? null,
    };
  });
  const counted = pieces.filter((i) => !UNCOUNTED_SLOTS.has(i.slot));
  const levels = counted.flatMap((i) => i.itemLevel ?? []);
  return {
    items: pieces,
    averageItemLevel: levels.length ? levels.reduce((a, b) => a + b) / levels.length : null,
    knownItemLevels: levels.length,
    countedItems: counted.length,
    epicItems: counted.filter((i) => EPIC_OR_BETTER.has(i.quality)).length,
  };
}
