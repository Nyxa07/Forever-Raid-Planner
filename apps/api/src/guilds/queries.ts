import { type GuildDetail, type GuildMember, mainTree } from '@frp/shared';
import { asc, desc, eq, inArray } from 'drizzle-orm';
import { findItems, toEquipment } from '../characters/gear.ts';
import { type CharacterRow, toCharacterDto } from '../characters/store.ts';
import type { DbOrTx } from '../db/index.ts';
import { characters, guilds, sheets } from '../db/schema.ts';
import { type GuildRights, guildRightsOf } from './rights.ts';
import { isSyncing } from './sync.ts';
import { webhookOf } from './webhook.ts';

type SheetRow = typeof sheets.$inferSelect;

/** Guildes de l'utilisateur et leurs membres connus, sans rien demander à Blizzard. */
export function listGuilds(db: DbOrTx, userId: number): GuildDetail[] {
  const rights = guildRightsOf(db, userId);
  const ids = [...rights.keys()];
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
      rank: character.guildRank,
      usesApp: character.userId !== null,
      sheet: sheet && {
        gear,
        specialization: mainTree(sheet.specializations)?.name ?? null,
        professions: sheet.professions.filter((p) => p.isPrimary).map((p) => p.name),
      },
    };
  };
  const rightsIn = (guildId: number) => {
    const { settings, rank, canConfigure } = rights.get(guildId) as GuildRights;
    return { settings, myRank: rank, canConfigure };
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
      ...rightsIn(id),
      hasDiscord: webhookOf(db, id) !== null,
      members: rows
        .filter(({ character }) => character.guildId === id)
        .map(({ character, sheet }) => toMember(character, sheet)),
    }));
}
