import { type GuildDetail, type GuildMember, mainTree } from '@frp/shared';
import { asc, desc, eq, inArray } from 'drizzle-orm';
import { findItems, toEquipment } from '../characters/gear.ts';
import { type CharacterRow, guildIdsOf, toCharacterDto } from '../characters/store.ts';
import type { DbOrTx } from '../db/index.ts';
import { characters, guilds, sheets } from '../db/schema.ts';
import { isSyncing } from './sync.ts';

type SheetRow = typeof sheets.$inferSelect;

/** Guildes de l'utilisateur et leurs membres connus, sans rien demander à Blizzard. */
export function listGuilds(db: DbOrTx, userId: number): GuildDetail[] {
  const ids = [...guildIdsOf(db, userId)];
  const rows = db
    .select({ character: characters, sheet: sheets })
    .from(characters)
    .leftJoin(sheets, eq(sheets.characterId, characters.id))
    .where(inArray(characters.guildId, ids))
    .orderBy(desc(characters.level), asc(characters.name), asc(characters.surname))
    .all();
  const known = findItems(
    db,
    rows.flatMap(({ sheet }) => sheet?.equipment ?? []),
  );

  const toMember = (character: CharacterRow, sheet: SheetRow | null): GuildMember => {
    const { guild: _, ...identity } = toCharacterDto(character, null);
    const { items: __, ...gear } = toEquipment(sheet?.equipment ?? [], known);
    return {
      ...identity,
      usesApp: character.userId !== null,
      sheet: sheet && {
        gear,
        specialization: mainTree(sheet.specializations)?.name ?? null,
        professions: sheet.professions.filter((p) => p.isPrimary).map((p) => p.name),
      },
    };
  };
  return db
    .select()
    .from(guilds)
    .where(inArray(guilds.id, ids))
    .orderBy(asc(guilds.name))
    .all()
    .map(({ id, name }) => ({
      id,
      name,
      syncing: isSyncing(db, id),
      members: rows
        .filter(({ character }) => character.guildId === id)
        .map(({ character, sheet }) => toMember(character, sheet)),
    }));
}
