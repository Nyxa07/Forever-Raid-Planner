import { randomBytes } from 'node:crypto';
import {
  groupCount,
  type RaidInput,
  type RaidPatch,
  type RosterInput,
  type SignupInput,
  SPECS,
} from '@frp/shared';
import { and, eq, gte, inArray, ne, sql } from 'drizzle-orm';
import type { Db, DbOrTx } from '../db/index.ts';
import { characters, groupMembers, groups, raidManagers, raids, signups } from '../db/schema.ts';
import { badRequest, conflict, forbidden } from '../errors.ts';
import { guildRightsOf } from '../guilds/rights.ts';
import {
  canTakeOver,
  findManagedRaid,
  findOwnedRaid,
  findRaid,
  hasStarted,
  type RaidRow,
  signupsOpen,
} from './access.ts';
import { copyStartedRaids, logRaid, logSignup } from './history.ts';

function requireFuture(startsAt: Date, now: Date) {
  if (hasStarted(startsAt, now)) throw badRequest('past_date', 'La date du raid est déjà passée');
}

/**
 * On ne réserve un raid qu'à une guilde dont on fait partie, et où son rang le permet. Vérifié à ce
 * moment seulement : perdre ce droit ensuite ne change rien aux raids déjà créés.
 */
function requireRaidRight(db: DbOrTx, userId: number, guildId: number | null) {
  if (guildId === null) return;
  const rights = guildRightsOf(db, userId).get(guildId);
  if (!rights) {
    throw badRequest('unknown_guild', "Aucun de tes personnages n'est dans cette guilde");
  }
  if (!rights.canCreateRaids) {
    throw forbidden('Ton rang ne te permet pas de créer un raid pour cette guilde');
  }
}

/**
 * Donne au raid le nombre de groupes que demande sa taille. Les joueurs d'un groupe retiré
 * redeviennent « à placer ».
 */
function fitGroups(tx: DbOrTx, raidId: string, raidSize: number) {
  const wanted = groupCount(raidSize);
  const current = tx
    .select({ id: groups.id })
    .from(groups)
    .where(eq(groups.raidId, raidId))
    .all().length;
  tx.delete(groups)
    .where(and(eq(groups.raidId, raidId), gte(groups.position, wanted)))
    .run();
  for (let position = current; position < wanted; position++) {
    tx.insert(groups)
      .values({ raidId, name: `Groupe ${position + 1}`, position })
      .run();
  }
}

/** Crée un raid, avec ses groupes vides, et renvoie son identifiant. */
export function createRaid(db: Db, ownerId: number, input: RaidInput, now: Date): string {
  const startsAt = new Date(input.startsAt);
  requireFuture(startsAt, now);
  requireRaidRight(db, ownerId, input.guildId);
  const id = randomBytes(16).toString('base64url');
  db.transaction((tx) => {
    tx.insert(raids)
      .values({ ...input, id, ownerId, startsAt })
      .run();
    fitGroups(tx, id, input.raidSize);
    logRaid(tx, id, now);
  });
  return id;
}

export function updateRaid(db: Db, raidId: string, userId: number, patch: RaidPatch, now: Date) {
  db.transaction((tx) => {
    const raid = findManagedRaid(tx, raidId, userId);
    const startsAt = patch.startsAt ? new Date(patch.startsAt) : raid.startsAt;
    // Renvoyer la date d'origine n'est pas déplacer le raid : un raid passé reste modifiable.
    if (startsAt.getTime() !== raid.startsAt.getTime()) requireFuture(startsAt, now);
    // De même pour la guilde, dont ce gestionnaire ne fait pas forcément partie.
    if (patch.guildId !== undefined && patch.guildId !== raid.guildId) {
      // Un gestionnaire l'amènerait sinon dans une guilde qu'il configure, pour se l'approprier.
      if (raid.ownerId !== userId) {
        throw forbidden('Seul le propriétaire du raid peut changer qui peut le voir');
      }
      requireRaidRight(tx, userId, patch.guildId);
    }
    copyStartedRaids(tx, now, raidId);
    tx.update(raids)
      .set({ ...patch, startsAt })
      .where(eq(raids.id, raidId))
      .run();
    logRaid(tx, raidId, now);
    const raidSize = patch.raidSize ?? raid.raidSize;
    if (groupCount(raidSize) !== groupCount(raid.raidSize)) {
      fitGroups(tx, raidId, raidSize);
      bumpRosterVersion(tx, raidId);
    }
  });
}

export function requireOpenSignups(raid: RaidRow, now: Date) {
  if (!signupsOpen(raid, now)) {
    throw conflict('signups_closed', 'Les inscriptions de ce raid sont closes');
  }
}

/** Inscrit le joueur, ou remplace son inscription. */
export function saveSignup(db: Db, raidId: string, userId: number, input: SignupInput, now: Date) {
  db.transaction((tx) => {
    requireOpenSignups(findRaid(tx, raidId, userId).raid, now);
    const owned = tx
      .select({ classId: characters.classId })
      .from(characters)
      .where(and(eq(characters.id, input.characterId), eq(characters.userId, userId)))
      .get();
    if (!owned) throw badRequest('unknown_character', "Ce personnage n'est pas sur ton compte");
    if (SPECS[input.spec].classId !== owned.classId) {
      throw badRequest('invalid_spec', "Cette spécialisation n'est pas de la classe du personnage");
    }

    const values = { ...input, updatedAt: now };
    const { id } = tx
      .insert(signups)
      .values({ raidId, userId, ...values })
      .onConflictDoUpdate({ target: [signups.raidId, signups.userId], set: values })
      .returning({ id: signups.id })
      .get();
    if (input.attendance === 'absent') freePlace(tx, raidId, id);
    logSignup(tx, raidId, userId, now);
  });
}

export function withdrawSignup(db: Db, raidId: string, userId: number, now: Date) {
  db.transaction((tx) => {
    requireOpenSignups(findRaid(tx, raidId, userId).raid, now);
    const mine = tx
      .select({ id: signups.id })
      .from(signups)
      .where(and(eq(signups.raidId, raidId), eq(signups.userId, userId)))
      .get();
    if (!mine) return;
    freePlace(tx, raidId, mine.id);
    tx.delete(signups).where(eq(signups.id, mine.id)).run();
    logSignup(tx, raidId, userId, now);
  });
}

function bumpRosterVersion(tx: DbOrTx, raidId: string) {
  tx.update(raids)
    .set({ rosterVersion: sql`${raids.rosterVersion} + 1` })
    .where(eq(raids.id, raidId))
    .run();
}

function freePlace(tx: DbOrTx, raidId: string, signupId: number) {
  const { changes } = tx.delete(groupMembers).where(eq(groupMembers.signupId, signupId)).run();
  if (changes > 0) bumpRosterVersion(tx, raidId);
}

/** Remplace toute la répartition, si personne ne l'a changée depuis `input.version`. */
export function saveRoster(db: Db, raidId: string, userId: number, input: RosterInput, now: Date) {
  db.transaction((tx) => {
    const raid = findManagedRaid(tx, raidId, userId);
    if (raid.rosterVersion !== input.version) {
      throw conflict('stale_roster', 'Les groupes ont changé entre-temps, recharge la page');
    }

    if (input.groups.length !== groupCount(raid.raidSize)) {
      throw badRequest('invalid_roster', 'Le nombre de groupes ne suit pas la taille du raid');
    }

    const inRaid = tx
      .select({ id: signups.id })
      .from(signups)
      .where(and(eq(signups.raidId, raidId), ne(signups.attendance, 'absent')))
      .all();
    const placeable = new Set(inRaid.map((s) => s.id));
    const placed = [...input.groups.flatMap((g) => g.signupIds), ...input.bench];
    if (new Set(placed).size < placed.length || placed.some((id) => !placeable.has(id))) {
      throw badRequest('invalid_roster', 'Un joueur est absent, désinscrit ou placé deux fois');
    }

    copyStartedRaids(tx, now, raidId);
    const allSignups = tx
      .select({ id: signups.id })
      .from(signups)
      .where(eq(signups.raidId, raidId));
    tx.delete(groupMembers).where(inArray(groupMembers.signupId, allSignups)).run();
    tx.delete(groups).where(eq(groups.raidId, raidId)).run();

    const place = (signupIds: number[], groupId: number | null) => {
      if (signupIds.length === 0) return;
      tx.insert(groupMembers)
        .values(signupIds.map((signupId, position) => ({ signupId, groupId, position })))
        .run();
    };
    input.groups.forEach(({ name, signupIds }, position) => {
      const group = tx
        .insert(groups)
        .values({ raidId, name, position })
        .returning({ id: groups.id })
        .get();
      place(signupIds, group.id);
    });
    place(input.bench, null);
    bumpRosterVersion(tx, raidId);
  });
}

export function publishRoster(
  db: Db,
  raidId: string,
  userId: number,
  published: boolean,
  now: Date,
) {
  db.transaction((tx) => {
    findManagedRaid(tx, raidId, userId);
    copyStartedRaids(tx, now, raidId);
    tx.update(raids).set({ rosterPublished: published }).where(eq(raids.id, raidId)).run();
    logRaid(tx, raidId, now);
  });
}

export function addManager(db: Db, raidId: string, userId: number, managerId: number) {
  db.transaction((tx) => {
    const raid = findOwnedRaid(tx, raidId, userId);
    if (managerId === raid.ownerId) return;
    const signup = tx
      .select({ id: signups.id })
      .from(signups)
      .where(and(eq(signups.raidId, raidId), eq(signups.userId, managerId)))
      .get();
    if (!signup) throw badRequest('not_signed_up', "Ce joueur n'est pas inscrit au raid");
    tx.insert(raidManagers).values({ raidId, userId: managerId }).onConflictDoNothing().run();
  });
}

/** Donne le raid à l'utilisateur. L'ancien propriétaire en reste gestionnaire, et peut être retiré. */
export function takeOverRaid(db: Db, raidId: string, userId: number) {
  db.transaction((tx) => {
    const access = findRaid(tx, raidId, userId);
    if (access.isOwner) return;
    if (!canTakeOver(tx, access, userId)) {
      throw forbidden(
        'Seuls ceux qui configurent la guilde du raid peuvent en devenir propriétaires',
      );
    }
    const mine = and(eq(raidManagers.raidId, raidId), eq(raidManagers.userId, userId));
    tx.delete(raidManagers).where(mine).run();
    tx.insert(raidManagers).values({ raidId, userId: access.raid.ownerId }).run();
    tx.update(raids).set({ ownerId: userId }).where(eq(raids.id, raidId)).run();
  });
}

/** Retire un gestionnaire : le propriétaire peut retirer les autres, chacun peut se retirer. */
export function removeManager(db: Db, raidId: string, userId: number, managerId: number) {
  db.transaction((tx) => {
    const raid =
      managerId === userId ? findRaid(tx, raidId, userId).raid : findOwnedRaid(tx, raidId, userId);
    if (managerId === raid.ownerId) {
      throw badRequest('owner_required', 'Le propriétaire du raid en reste gestionnaire');
    }
    tx.delete(raidManagers)
      .where(and(eq(raidManagers.raidId, raidId), eq(raidManagers.userId, managerId)))
      .run();
  });
}
