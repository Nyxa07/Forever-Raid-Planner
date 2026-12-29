import type { GuildSettings } from '@frp/shared';
import { and, eq, isNotNull, min } from 'drizzle-orm';
import type { DbOrTx } from '../db/index.ts';
import { characters, guildSettings } from '../db/schema.ts';
import { badRequest, forbidden, notFound } from '../errors.ts';

/** Le GM et le rang juste en dessous : les officiers, dans une guilde qui garde les rangs du jeu. */
const DEFAULT_SETTINGS: GuildSettings = { raidRank: 1, settingsRank: 1 };

export interface GuildRights {
  /** Celui de son personnage le mieux placé ; null si aucun n'est connu. */
  rank: number | null;
  settings: GuildSettings;
  canCreateRaids: boolean;
  /** Changer les réglages, et reprendre un raid de la guilde. */
  canConfigure: boolean;
}

/**
 * Guildes dont l'utilisateur a au moins un personnage membre, et ses droits dans chacune. Seul endroit
 * qui les décide. Un rang inconnu ne donne que ceux de tous les membres.
 */
export function guildRightsOf(db: DbOrTx, userId: number): Map<number, GuildRights> {
  const rows = db
    .select({
      guildId: characters.guildId,
      rank: min(characters.guildRank),
      chosen: guildSettings,
    })
    .from(characters)
    .leftJoin(guildSettings, eq(guildSettings.guildId, characters.guildId))
    .where(and(eq(characters.userId, userId), isNotNull(characters.guildId)))
    .groupBy(characters.guildId)
    .all();
  return new Map(
    rows.flatMap(({ guildId, rank, chosen }) => {
      if (guildId === null) return [];
      const { raidRank, settingsRank } = chosen ?? DEFAULT_SETTINGS;
      const reaches = (last: number) => rank !== null && rank <= last;
      const rights = {
        rank,
        settings: { raidRank, settingsRank },
        canCreateRaids: raidRank === null || reaches(raidRank),
        canConfigure: reaches(settingsRank),
      };
      return [[guildId, rights]];
    }),
  );
}

/** Ses droits dans la guilde s'il peut la configurer ; 404 s'il n'en est pas membre, 403 sinon. */
export function requireConfigure(db: DbOrTx, guildId: number, userId: number): GuildRights {
  const rights = guildRightsOf(db, userId).get(guildId);
  if (!rights) throw notFound('Guilde');
  if (!rights.canConfigure) throw forbidden('Ton rang ne te permet pas de configurer la guilde');
  return rights;
}

/** Change les réglages d'une guilde, sans pouvoir s'en retirer le droit : le GM le garde donc toujours. */
export function saveGuildSettings(
  db: DbOrTx,
  guildId: number,
  userId: number,
  settings: GuildSettings,
) {
  db.transaction((tx) => {
    const { rank } = requireConfigure(tx, guildId, userId);
    if (rank !== null && settings.settingsRank < rank) {
      throw badRequest('own_rank', 'Tu ne peux pas te retirer le droit de configurer la guilde');
    }
    tx.insert(guildSettings)
      .values({ guildId, ...settings })
      .onConflictDoUpdate({ target: guildSettings.guildId, set: settings })
      .run();
  });
}
