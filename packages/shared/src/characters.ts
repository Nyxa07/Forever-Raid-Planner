import { z } from 'zod';

export const meSchema = z.object({
  id: z.number().int(),
  /** BattleTag sans son numéro : « Nyxa », jamais « Nyxa#1234 ». */
  displayName: z.string(),
});
export type Me = z.infer<typeof meSchema>;

export const factionSchema = z.enum(['ALLIANCE', 'HORDE', 'NEUTRAL']);
export type Faction = z.infer<typeof factionSchema>;

export const guildSchema = z.object({ id: z.number().int(), name: z.string() });
export type Guild = z.infer<typeof guildSchema>;

export const characterSchema = z.object({
  id: z.number().int(),
  /** Prénom et nom : « Luvia Stav ». Forever n'a pas de royaumes. */
  fullName: z.string(),
  level: z.number().int(),
  classId: z.number().int(),
  className: z.string(),
  raceName: z.string(),
  faction: factionSchema,
  /** PvP, Normal, RP ou RP-PvP ; remplace le royaume. */
  rulesetName: z.string().nullable(),
  /** null sans guilde, ou quand Blizzard ne la donne pas (niveau inférieur à 10). */
  guild: guildSchema.nullable(),
});
export type Character = z.infer<typeof characterSchema>;

export const equipmentItemSchema = z.object({
  slot: z.string(),
  slotName: z.string(),
  itemId: z.number().int(),
  name: z.string(),
  quality: z.string(),
  itemLevel: z.number().int().nullable(),
  iconUrl: z.string().nullable(),
  enchantments: z.array(z.string()),
});
export type EquipmentItem = z.infer<typeof equipmentItemSchema>;

export const equipmentSchema = z.object({
  items: z.array(equipmentItemSchema),
  /** Moyenne sur les pièces dont le niveau est connu ; null si aucune ne l'est. */
  averageItemLevel: z.number().nullable(),
  /** Pièces prises en compte dans la moyenne, et pièces qui devraient l'être. */
  knownItemLevels: z.number().int(),
  countedItems: z.number().int(),
  fetchedAt: z.iso.datetime(),
});
export type Equipment = z.infer<typeof equipmentSchema>;

export const errorSchema = z.object({ code: z.string(), message: z.string() });
export type ApiError = z.infer<typeof errorSchema>;
