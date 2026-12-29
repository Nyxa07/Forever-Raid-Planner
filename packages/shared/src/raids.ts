import { z } from 'zod';
import { characterSchema } from './characters.ts';
import { LIMITS } from './limits.ts';
import { SPEC_IDS } from './specs.ts';
import { ATTENDANCES, groupCount, INSTANCE_IDS, ROLES } from './wow.ts';

/** `closed` ferme les inscriptions ; elles se ferment aussi d'elles-mêmes à l'heure du raid. */
export const raidStatusSchema = z.enum(['open', 'closed', 'cancelled']);
export type RaidStatus = z.infer<typeof raidStatusSchema>;

export const raidInputSchema = z.object({
  title: z.string().trim().min(1, 'Titre obligatoire').max(LIMITS.title),
  instance: z.enum(INSTANCE_IDS),
  startsAt: z.iso.datetime(),
  raidSize: z.number().int().min(LIMITS.raidSize.min).max(LIMITS.raidSize.max),
  // Sans valeur par défaut : `partial()` la garderait, et chaque PATCH effacerait le champ.
  description: z.string().trim().max(LIMITS.description),
  /** Guilde à laquelle le raid est réservé ; null l'ouvre à toute personne ayant le lien. */
  guildId: z.number().int().nullable(),
});
export type RaidInput = z.infer<typeof raidInputSchema>;

export const raidPatchSchema = raidInputSchema.extend({ status: raidStatusSchema }).partial();
export type RaidPatch = z.infer<typeof raidPatchSchema>;

export const signupInputSchema = z.object({
  characterId: z.number().int(),
  /** Une spécialisation de la classe du personnage ; elle donne son rôle. */
  spec: z.enum(SPEC_IDS),
  attendance: z.enum(ATTENDANCES),
  comment: z.string().trim().max(LIMITS.comment).default(''),
});
export type SignupInput = z.infer<typeof signupInputSchema>;

export const signupSchema = z.object({
  id: z.number().int(),
  userId: z.number().int(),
  playerName: z.string(),
  /** null quand les données Blizzard du personnage ont expiré. */
  character: characterSchema.nullable(),
  /** Vrai si l'utilisateur peut ouvrir la fiche de ce personnage. */
  sheetVisible: z.boolean(),
  spec: z.enum(SPEC_IDS),
  /** Celui que donne `spec`. */
  role: z.enum(ROLES),
  attendance: z.enum(ATTENDANCES),
  comment: z.string(),
  updatedAt: z.iso.datetime(),
});
export type Signup = z.infer<typeof signupSchema>;

export const rosterGroupSchema = z.object({
  name: z.string().trim().min(1).max(LIMITS.groupName),
  signupIds: z.array(z.number().int()),
});

/**
 * Un raid a toujours `groupCount(raidSize)` groupes. Un inscrit absent des groupes et des remplaçants
 * est « à placer ».
 */
export const rosterSchema = z.object({
  groups: z.array(rosterGroupSchema).max(groupCount(LIMITS.raidSize.max)),
  bench: z.array(z.number().int()),
});
export type Roster = z.infer<typeof rosterSchema>;

/** `version` est celle lue par le client : un enregistrement concurrent renvoie 409. */
export const rosterInputSchema = rosterSchema.extend({ version: z.number().int() });
export type RosterInput = z.infer<typeof rosterInputSchema>;

/** Répartition proposée, jamais enregistrée : la garder, c'est l'envoyer comme `RosterInput`. */
export const rosterProposalSchema = rosterInputSchema.extend({
  /** Date du raid dont des joueurs retrouvent leur groupe ; null si aucun n'est dans ce cas. */
  previousStartsAt: z.iso.datetime().nullable(),
});
export type RosterProposal = z.infer<typeof rosterProposalSchema>;

export const publicationInputSchema = z.object({ published: z.boolean() });

/** `postedAt` est celui lu par le client : un message publié entre-temps renvoie 409. */
export const discordPostInputSchema = z.object({ postedAt: z.iso.datetime().nullable() });

export const roleCountsSchema = z.record(z.enum(ROLES), z.number().int());

export const raidSummarySchema = z.object({
  id: z.string(),
  title: z.string(),
  instance: z.enum(INSTANCE_IDS),
  startsAt: z.iso.datetime(),
  raidSize: z.number().int(),
  status: raidStatusSchema,
  /** Vrai si l'utilisateur peut encore s'inscrire ou modifier son inscription. */
  signupsOpen: z.boolean(),
  /** Inscrits présents, par rôle. */
  presentByRole: roleCountsSchema,
  isManager: z.boolean(),
  myAttendance: z.enum(ATTENDANCES).nullable(),
});
export type RaidSummary = z.infer<typeof raidSummarySchema>;

export const raidDetailSchema = raidSummarySchema.extend({
  description: z.string(),
  guildId: z.number().int().nullable(),
  /** null si le raid est ouvert, ou si plus aucun personnage connu n'est dans cette guilde. */
  guildName: z.string().nullable(),
  isOwner: z.boolean(),
  /** Vrai si l'utilisateur peut en devenir propriétaire, parce qu'il configure la guilde du raid. */
  canTakeOver: z.boolean(),
  managers: z.array(z.object({ userId: z.number().int(), name: z.string(), isOwner: z.boolean() })),
  signups: z.array(signupSchema),
  /** null pour qui ne peut pas l'y publier, ou si la guilde du raid n'est reliée à aucun Discord. */
  discord: z
    .object({
      /** Dernier message publié ; null si le raid n'y a pas encore été annoncé. */
      postedAt: z.iso.datetime().nullable(),
    })
    .nullable(),
  rosterPublished: z.boolean(),
  /** null pour un joueur tant que les groupes ne sont pas publiés. */
  roster: rosterSchema.extend({ version: z.number().int() }).nullable(),
});
export type RaidDetail = z.infer<typeof raidDetailSchema>;
