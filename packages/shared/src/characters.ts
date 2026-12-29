import { z } from 'zod';
import { LIMITS } from './limits.ts';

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

/** Une guilde de l'utilisateur, et ce que son meilleur rang lui permet d'y faire. */
export const ownGuildSchema = guildSchema.extend({ canCreateRaids: z.boolean() });
export type OwnGuild = z.infer<typeof ownGuildSchema>;

/** Un personnage de l'utilisateur, avec de quoi préremplir son inscription et créer un raid. */
export const ownCharacterSchema = characterSchema.extend({
  guild: ownGuildSchema.nullable(),
  /** Arbre principal de sa spécialisation à sa dernière déconnexion ; null si l'app l'ignore. */
  mainTreeId: z.number().int().nullable(),
});
export type OwnCharacter = z.infer<typeof ownCharacterSchema>;

/**
 * Ce que l'infobulle du jeu dit d'une pièce, au-delà de son nom : les textes de Blizzard, tels quels.
 * Il en manque souvent ; null ou une liste vide, la ligne ne s'affiche pas.
 */
export const itemDetailsSchema = z.object({
  /** « Lié quand ramassé », « Unique ». */
  restrictions: z.array(z.string()),
  /** « Deux mains », là où `slotName` dit « Main droite ». */
  position: z.string().nullable(),
  /** « Plaques », « Epée » ; null quand le jeu ne le montre pas, pour un anneau par exemple. */
  type: z.string().nullable(),
  weapon: z
    .object({
      damage: z.string().nullable(),
      speed: z.string().nullable(),
      dps: z.string().nullable(),
    })
    .nullable(),
  armor: z.string().nullable(),
  /** `isBonus` : en vert dans le jeu, comme les effets ; les autres sont en blanc. */
  stats: z.array(z.object({ text: z.string(), isBonus: z.boolean() })),
  /** « Equipé : … », « Utiliser : … ». */
  effects: z.array(z.string()),
  set: z
    .object({
      /** Avec les pièces portées sur le total : « Armure du bestiaire (5/8) ». */
      name: z.string(),
      bonuses: z.array(z.object({ text: z.string(), isActive: z.boolean() })),
    })
    .nullable(),
  /** Classes et niveau requis. */
  requirements: z.array(z.string()),
});
export type ItemDetails = z.infer<typeof itemDetailsSchema>;

export const equipmentItemSchema = z.object({
  slot: z.string(),
  slotName: z.string(),
  itemId: z.number().int(),
  name: z.string(),
  quality: z.string(),
  itemLevel: z.number().int().nullable(),
  iconUrl: z.string().nullable(),
  enchantments: z.array(z.string()),
  details: itemDetailsSchema,
});
export type EquipmentItem = z.infer<typeof equipmentItemSchema>;

/** Aperçu d'un équipement, hors chemise, tabard et munitions. */
export const gearSchema = z.object({
  /** Moyenne sur les pièces dont le niveau est connu ; null si aucune ne l'est. */
  averageItemLevel: z.number().nullable(),
  /** Pièces prises en compte dans la moyenne, et pièces qui devraient l'être. */
  knownItemLevels: z.number().int(),
  countedItems: z.number().int(),
  epicItems: z.number().int(),
});
export type Gear = z.infer<typeof gearSchema>;

export const equipmentSchema = gearSchema.extend({ items: z.array(equipmentItemSchema) });
export type Equipment = z.infer<typeof equipmentSchema>;

export const specializationSchema = z.object({
  /** Celle du personnage à sa dernière déconnexion ; il peut en avoir une seconde. */
  isActive: z.boolean(),
  /** Arbres de talents, du plus rempli au moins rempli : le premier donne son nom à la spécialisation. */
  trees: z.array(z.object({ id: z.number().int(), name: z.string(), points: z.number().int() })),
});
export type Specialization = z.infer<typeof specializationSchema>;

export const professionSchema = z.object({
  name: z.string(),
  level: z.number().int(),
  maxLevel: z.number().int(),
  /** Faux pour la cuisine, la pêche et le secourisme, que tout le monde peut avoir. */
  isPrimary: z.boolean(),
});
export type Profession = z.infer<typeof professionSchema>;

/** Dégâts d'un coup d'arme ; null sans arme. */
const damageSchema = z.object({ min: z.number(), max: z.number() }).nullable();
/** Toucher, critique, hâte et expertise sont des pourcentages, comme esquive, parade et blocage. */
const attackSchema = z.object({ hit: z.number(), crit: z.number(), haste: z.number() });

/** Statistiques totales d'un personnage à sa dernière déconnexion, buffs et malus du moment compris. */
export const statisticsSchema = z.object({
  health: z.number(),
  /** Mana, rage ou énergie. */
  resource: z.object({ name: z.string(), max: z.number() }),
  strength: z.number(),
  agility: z.number(),
  stamina: z.number(),
  intellect: z.number(),
  spirit: z.number(),
  armor: z.number(),
  defense: z.number(),
  dodge: z.number(),
  parry: z.number(),
  block: z.number(),
  melee: attackSchema.extend({
    mainHand: damageSchema,
    offHand: damageSchema,
    attackPower: z.number(),
    expertise: z.number(),
  }),
  ranged: attackSchema.extend({ weapon: damageSchema, attackPower: z.number() }),
  spells: attackSchema.extend({
    power: z.number(),
    healing: z.number(),
    penetration: z.number(),
  }),
  /** Toutes les 5 secondes, au repos ou en incantant ; null pour qui n'utilise pas de mana. */
  manaRegen: z.object({ resting: z.number(), casting: z.number() }).nullable(),
  resistances: z.object({
    fire: z.number(),
    nature: z.number(),
    frost: z.number(),
    shadow: z.number(),
    arcane: z.number(),
  }),
});
export type Statistics = z.infer<typeof statisticsSchema>;

/** Fiche détaillée d'un personnage. */
export const characterSheetSchema = z.object({
  character: characterSchema,
  equipment: equipmentSchema,
  specializations: z.array(specializationSchema),
  professions: z.array(professionSchema),
  /** null tant que Blizzard ne les a pas données. */
  statistics: statisticsSchema.nullable(),
  /** Blizzard met la fiche à jour quand le joueur se déconnecte du jeu. */
  lastPlayedAt: z.iso.datetime().nullable(),
  /** Dernière fois que Blizzard a confirmé la fiche ; elle peut dater, s'il est en panne. */
  checkedAt: z.iso.datetime(),
});
export type CharacterSheet = z.infer<typeof characterSheetSchema>;

/** 0 est le GM, 1 le rang juste en dessous. Blizzard ne donne pas leur nom. */
const guildRankSchema = z.number().int().min(0).max(LIMITS.guildRank);

/** Qui a quel droit dans une guilde : tous ceux du GM jusqu'au rang donné, compris. */
export const guildSettingsSchema = z.object({
  /** Créer un raid réservé à la guilde ; null l'autorise à tous ses membres. */
  raidRank: guildRankSchema.nullable(),
  /** Changer ces réglages, et reprendre un raid de la guilde. */
  settingsRank: guildRankSchema,
});
export type GuildSettings = z.infer<typeof guildSettingsSchema>;

/** Adresse d'un webhook Discord. Secrète : l'API ne la rend jamais. */
export const webhookInputSchema = z.object({ url: z.string().max(LIMITS.webhookUrl) });

export const guildMemberSchema = characterSchema.omit({ guild: true }).extend({
  /** null tant que Blizzard ne l'a pas donné. */
  rank: z.number().int().nullable(),
  /** Vrai si son joueur s'est déjà connecté à l'app. */
  usesApp: z.boolean(),
  /** null tant que sa fiche n'a pas été lue, ou s'il n'en a pas. */
  sheet: z
    .object({
      gear: gearSchema,
      /** Spécialisation active ; null sans aucun point de talent. */
      specialization: z.string().nullable(),
      /** Métiers principaux. */
      professions: z.array(z.string()),
    })
    .nullable(),
});
export type GuildMember = z.infer<typeof guildMemberSchema>;

export const guildDetailSchema = guildSchema.extend({
  members: z.array(guildMemberSchema),
  settings: guildSettingsSchema,
  /** Meilleur rang de l'utilisateur ; null s'il est inconnu. */
  myRank: z.number().int().nullable(),
  /** Vrai si ce rang lui permet de changer les réglages. */
  canConfigure: z.boolean(),
  /** Vrai si ses raids peuvent être annoncés sur Discord. */
  hasDiscord: z.boolean(),
  /** Vrai pendant que l'app lit les membres et leurs fiches chez Blizzard. */
  syncing: z.boolean(),
});
export type GuildDetail = z.infer<typeof guildDetailSchema>;

export const errorSchema = z.object({ code: z.string(), message: z.string() });
export type ApiError = z.infer<typeof errorSchema>;
