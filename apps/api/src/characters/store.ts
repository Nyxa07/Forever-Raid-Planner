import { type Character, mainTree, type OwnCharacter } from '@frp/shared';
import { and, asc, desc, eq, isNull, lte, notInArray, or, type SQL, sql } from 'drizzle-orm';
import type {
  BlizzardCharacter,
  BlizzardGuild,
  CharacterList,
  GuildMemberList,
} from '../blizzard/client.ts';
import type { Db, DbOrTx } from '../db/index.ts';
import { characters, guilds, sheets } from '../db/schema.ts';
import { guildRightsOf } from '../guilds/rights.ts';

export type CharacterRow = typeof characters.$inferSelect;
export type GuildRow = typeof guilds.$inferSelect;

export function toCharacterDto(row: CharacterRow, guild: GuildRow | null): Character {
  return {
    id: row.id,
    fullName: [row.name, row.surname].filter(Boolean).join(' '),
    level: row.level,
    classId: row.classId,
    className: row.className,
    raceName: row.raceName,
    faction: row.faction,
    rulesetName: row.rulesetName,
    guild: guild && { id: guild.id, name: guild.name },
  };
}

function saveGuild(db: DbOrTx, { id, name, slug }: BlizzardGuild) {
  db.insert(guilds)
    .values({ id, name, slug })
    .onConflictDoUpdate({
      target: guilds.id,
      set: { name, slug: sql`coalesce(excluded.slug, ${guilds.slug})` },
    })
    .run();
}

/**
 * Seul endroit qui change la guilde d'un personnage. Sa fiche et la liste des membres se contredisent
 * après une arrivée ou une exclusion : la plus récente des deux informations l'emporte. Changer de
 * guilde fait perdre son rang.
 */
function setGuild(db: DbOrTx, who: SQL | undefined, guildId: number | null, asOf: Date) {
  db.update(characters)
    .set({
      guildId,
      guildRank: sql`case when ${characters.guildId} = ${guildId} then ${characters.guildRank} end`,
      guildAsOf: asOf,
    })
    .where(and(who, knownBefore(asOf)))
    .run();
}
const knownBefore = (asOf: Date) =>
  or(isNull(characters.guildAsOf), lte(characters.guildAsOf, asOf));

/** Crée ou met à jour un personnage d'après sa fiche. Sans `userId`, son joueur ne change pas. */
export function saveCharacter(
  db: DbOrTx,
  character: BlizzardCharacter,
  now: Date,
  userId?: number,
) {
  const { id, guild, lastPlayedAt, ...identity } = character;
  const values = { ...identity, userId, refreshedAt: now };
  db.insert(characters)
    .values({ id, ...values })
    .onConflictDoUpdate({ target: characters.id, set: values })
    .run();
  // Une guilde absente (`undefined`) n'a pas pu être lue : celle déjà connue reste.
  if (guild === undefined) return;
  if (guild) saveGuild(db, guild);
  setGuild(
    db,
    eq(characters.id, id),
    guild === null ? null : guild.id,
    lastPlayedAt ?? new Date(0),
  );
}

/** Enregistre les membres d'une guilde, et en retire ceux qui n'y figurent plus. */
export function importMembers(db: Db, guildId: number, list: GuildMemberList, now: Date) {
  db.transaction((tx) => {
    for (const { id, rank, ...identity } of list.members) {
      const values = { ...identity, refreshedAt: now };
      tx.insert(characters)
        .values({ id, ...values, raceName: 'Race inconnue' })
        .onConflictDoUpdate({ target: characters.id, set: values })
        .run();
      setGuild(tx, eq(characters.id, id), guildId, list.asOf);
      // Même si sa fiche est plus récente que la liste : elle confirme la guilde, sans dire le rang.
      tx.update(characters)
        .set({ guildRank: rank })
        .where(and(eq(characters.id, id), eq(characters.guildId, guildId)))
        .run();
    }
    if (!list.complete) return;
    const gone = and(
      eq(characters.guildId, guildId),
      knownBefore(list.asOf),
      notInArray(
        characters.id,
        list.members.map((m) => m.id),
      ),
    );
    tx.delete(characters)
      .where(and(gone, isNull(characters.userId)))
      .run();
    setGuild(tx, gone, null, list.asOf);
  });
}

/** Enregistre les personnages du compte et retire ceux qui n'y figurent plus. */
export function importCharacters(db: Db, userId: number, list: CharacterList, now: Date) {
  db.transaction((tx) => {
    for (const character of list.characters) saveCharacter(tx, character, now, userId);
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

export function listCharacters(db: Db, userId: number): OwnCharacter[] {
  const rights = guildRightsOf(db, userId);
  return db
    .select({ character: characters, guild: guilds, talents: sheets.specializations })
    .from(characters)
    .leftJoin(guilds, eq(guilds.id, characters.guildId))
    .leftJoin(sheets, eq(sheets.characterId, characters.id))
    .where(eq(characters.userId, userId))
    .orderBy(desc(characters.level), asc(characters.name))
    .all()
    .map(({ character, guild, talents }) => ({
      ...toCharacterDto(character, guild),
      guild: guild && {
        id: guild.id,
        name: guild.name,
        canCreateRaids: rights.get(guild.id)?.canCreateRaids ?? false,
      },
      mainTreeId: mainTree(talents ?? [])?.id ?? null,
    }));
}

/** Nom d'une guilde ; null si plus aucun personnage connu n'en fait partie. */
export function findGuildName(db: DbOrTx, guildId: number): string | null {
  return db.select().from(guilds).where(eq(guilds.id, guildId)).get()?.name ?? null;
}
