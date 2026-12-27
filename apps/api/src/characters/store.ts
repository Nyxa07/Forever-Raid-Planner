import type { Character } from '@frp/shared';
import { and, asc, desc, eq, notInArray } from 'drizzle-orm';
import type { CharacterList } from '../blizzard/client.ts';
import type { Db } from '../db/index.ts';
import { characters } from '../db/schema.ts';

export type CharacterRow = typeof characters.$inferSelect;

export function toCharacterDto(row: CharacterRow): Character {
  return {
    id: row.id,
    fullName: [row.name, row.surname].filter(Boolean).join(' '),
    level: row.level,
    classId: row.classId,
    className: row.className,
    raceName: row.raceName,
    faction: row.faction,
    rulesetName: row.rulesetName,
  };
}

/** Enregistre les personnages du compte et retire ceux qui n'y figurent plus. */
export function importCharacters(db: Db, userId: number, list: CharacterList, now: Date) {
  db.transaction((tx) => {
    for (const { id, ...data } of list.characters) {
      const values = { ...data, userId, refreshedAt: now };
      tx.insert(characters)
        .values({ id, ...values })
        .onConflictDoUpdate({ target: characters.id, set: values })
        .run();
    }
    // L'API renvoie parfois 404 à tort : sans liste complète, la purge des 30 jours fera le tri.
    if (!list.complete) return;
    tx.delete(characters)
      .where(
        and(
          eq(characters.userId, userId),
          notInArray(
            characters.id,
            list.characters.map((c) => c.id),
          ),
        ),
      )
      .run();
  });
}

export function listCharacters(db: Db, userId: number): Character[] {
  return db
    .select()
    .from(characters)
    .where(eq(characters.userId, userId))
    .orderBy(desc(characters.level), asc(characters.name))
    .all()
    .map(toCharacterDto);
}
