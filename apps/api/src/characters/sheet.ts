import type { CharacterSheet } from '@frp/shared';
import { eq } from 'drizzle-orm';
import type { DbOrTx } from '../db/index.ts';
import { characters, guilds, sheets } from '../db/schema.ts';
import { AppError, notFound } from '../errors.ts';
import { guildRightsOf } from '../guilds/rights.ts';
import { managesSignupOf } from '../raids/access.ts';
import { findItems, toEquipment } from './gear.ts';
import { isRefreshAsked, type RefreshDeps, refreshCharacter } from './refresh.ts';
import { type CharacterRow, toCharacterDto } from './store.ts';

const FRESH_MS = 15 * 60_000;

type Viewed = Pick<CharacterRow, 'userId' | 'guildId'>;

/** Dit si l'utilisateur voit la fiche d'un personnage hors de tout raid : le sien, ou de sa guilde. */
export function sheetViewer(db: DbOrTx, userId: number) {
  const myGuilds = guildRightsOf(db, userId);
  return (character: Viewed) =>
    character.userId === userId || (character.guildId !== null && myGuilds.has(character.guildId));
}

function findVisible(db: DbOrTx, characterId: number, userId: number): CharacterRow {
  const character = db.select().from(characters).where(eq(characters.id, characterId)).get();
  const visible =
    character && (sheetViewer(db, userId)(character) || managesSignupOf(db, userId, characterId));
  if (!visible) throw notFound('Personnage');
  return character;
}

function readSheet(db: DbOrTx, characterId: number): CharacterSheet | null {
  const row = db
    .select({ character: characters, guild: guilds, sheet: sheets })
    .from(characters)
    .innerJoin(sheets, eq(sheets.characterId, characters.id))
    .leftJoin(guilds, eq(guilds.id, characters.guildId))
    .where(eq(characters.id, characterId))
    .get();
  if (!row) return null;
  const { character, guild, sheet } = row;
  return {
    character: toCharacterDto(character, guild),
    equipment: toEquipment(sheet.equipment, findItems(db, sheet.equipment)),
    specializations: sheet.specializations,
    professions: sheet.professions,
    statistics: sheet.statistics,
    lastPlayedAt: sheet.lastPlayedAt?.toISOString() ?? null,
    checkedAt: sheet.checkedAt.toISOString(),
  };
}

/**
 * Ouvre la fiche d'un personnage, après l'avoir actualisée si elle a plus de 15 minutes ou si son joueur
 * le demande.
 */
export function createSheetOpener(deps: RefreshDeps) {
  const { db, now } = deps;
  /** Lectures en cours : ouvrir la même fiche à plusieurs ne la demande qu'une fois. */
  const running = new Map<number, Promise<boolean>>();

  function refresh(character: CharacterRow): Promise<boolean> {
    const current = running.get(character.id);
    if (current) return current;
    const started = refreshCharacter(deps, character).finally(() => running.delete(character.id));
    running.set(character.id, started);
    return started;
  }

  return async (characterId: number, userId: number): Promise<CharacterSheet> => {
    const character = findVisible(db, characterId, userId);
    const known = db.select().from(sheets).where(eq(sheets.characterId, characterId)).get();
    const isFresh =
      known &&
      known.checkedAt.getTime() > now().getTime() - FRESH_MS &&
      !isRefreshAsked(db, characterId, known.checkedAt);
    if (!isFresh) {
      try {
        await refresh(character);
      } catch (cause) {
        // La dernière fiche connue vaut mieux qu'une erreur.
        const message = 'Battle.net ne répond pas, réessaie dans un instant';
        if (!known) throw new AppError(502, 'blizzard_unavailable', message, { cause });
      }
    }
    const sheet = readSheet(db, characterId);
    if (!sheet) {
      throw new AppError(
        404,
        'sheet_unavailable',
        "Blizzard ne donne pas la fiche de ce personnage. Il doit avoir atteint le niveau 10, puis s'être déconnecté du jeu.",
      );
    }
    return sheet;
  };
}
