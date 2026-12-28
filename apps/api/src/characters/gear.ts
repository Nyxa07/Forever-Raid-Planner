import type { Equipment } from '@frp/shared';
import { gte, inArray, sql } from 'drizzle-orm';
import type { BlizzardClient, BlizzardItem, WornItem } from '../blizzard/client.ts';
import type { Db, DbOrTx } from '../db/index.ts';
import { itemLevels, items } from '../db/schema.ts';
import type { ItemLevels } from '../wowsims.ts';

/** Emplacements sans valeur de combat, exclus de la moyenne. */
const UNCOUNTED_SLOTS = new Set(['SHIRT', 'TABARD', 'AMMO']);
const EPIC_OR_BETTER = new Set(['EPIC', 'LEGENDARY']);
/** Blizzard peut finir par publier ce qui manque à un objet : le redemander de temps en temps. */
const RETRY_INCOMPLETE_MS = 7 * 86_400_000;

interface KnownItem extends BlizzardItem {
  /** Dernière lecture chez Blizzard ; null s'il n'a pas encore répondu pour cet objet. */
  readAt: Date | null;
}
type KnownItems = Map<number, KnownItem>;

/** Le niveau publié par Blizzard l'emporte sur celui de WoWSims. */
export function findItems(db: DbOrTx, worn: WornItem[]): KnownItems {
  const ids = [...new Set(worn.map((piece) => piece.itemId))];
  const published = db.select().from(items).where(inArray(items.id, ids)).all();
  const levels = db.select().from(itemLevels).where(inArray(itemLevels.itemId, ids)).all();
  const known: KnownItems = new Map(
    ids.map((id) => [id, { level: null, iconUrl: null, readAt: null }]),
  );
  for (const { itemId, level } of levels) known.set(itemId, { level, iconUrl: null, readAt: null });
  for (const { id, level, iconUrl, readAt } of published) {
    known.set(id, { level: level ?? known.get(id)?.level ?? null, iconUrl, readAt });
  }
  return known;
}

/** Relit les niveaux de WoWSims s'ils datent d'avant `readBefore`. Un échec laisse ceux déjà connus. */
export async function refreshItemLevels(
  db: Db,
  fetchItemLevels: () => Promise<ItemLevels>,
  readBefore: Date,
  now: () => Date,
) {
  const isFresh = gte(itemLevels.readAt, readBefore);
  if (db.select().from(itemLevels).where(isFresh).limit(1).get()) return;
  const levels = await fetchItemLevels();
  const readAt = now();
  db.transaction((tx) => {
    // Sans vider la table : un objet disparu de la source garde son dernier niveau.
    for (const [itemId, level] of levels) {
      tx.insert(itemLevels)
        .values({ itemId, level, readAt })
        .onConflictDoUpdate({ target: itemLevels.itemId, set: { level, readAt } })
        .run();
    }
  });
}

/** Demande à Blizzard les seuls objets encore jamais vus, ou restés incomplets depuis longtemps. */
export async function loadItems(
  db: DbOrTx,
  blizzard: BlizzardClient,
  worn: WornItem[],
  now: Date,
): Promise<void> {
  const retryBefore = now.getTime() - RETRY_INCOMPLETE_MS;
  const missing = [...findItems(db, worn)].filter(
    ([, { level, iconUrl, readAt }]) =>
      (level === null || !iconUrl) && (!readAt || readAt.getTime() <= retryBefore),
  );
  await Promise.all(
    missing.map(async ([id]) => {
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
