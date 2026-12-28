import type { RosterProposal } from '@frp/shared';
import { and, desc, eq, isNotNull, lt, ne, or } from 'drizzle-orm';
import type { DbOrTx } from '../db/index.ts';
import { characters, groupMembers, groups, raids, sheets, signups } from '../db/schema.ts';
import { findManagedRaid, type RaidRow, raidsSeenBy } from './access.ts';
import { compose, type Player } from './compose.ts';
import { getRoster } from './queries.ts';
import { RAID_RULES, rulesFor } from './rules.ts';

/** Propose une place à chaque inscrit qui n'en a pas, sans rien enregistrer. */
export function proposeRoster(db: DbOrTx, raidId: string, userId: number): RosterProposal {
  const raid = findManagedRaid(db, raidId, userId);
  const previous = findPrevious(db, raid, userId);
  const previousPlaces = previous ? listPlaces(db, previous.id) : [];
  const players = db
    .select({ signup: signups, classId: characters.classId, talents: sheets.specializations })
    .from(signups)
    .leftJoin(characters, eq(characters.id, signups.characterId))
    .leftJoin(sheets, eq(sheets.characterId, characters.id))
    .where(and(eq(signups.raidId, raidId), ne(signups.attendance, 'absent')))
    .orderBy(signups.id)
    .all()
    .map(({ signup, classId, talents }): Player => {
      const place = previousPlaces.find(
        (p) => p.userId === signup.userId && p.role === signup.role,
      );
      return {
        signupId: signup.id,
        role: signup.role,
        classId,
        trees: (talents ?? []).flatMap(({ trees }) => trees[0]?.id ?? []),
        maybe: signup.attendance === 'maybe',
        previousGroup: place?.group ?? null,
      };
    });
  const rules = rulesFor(raid.raidSize, RAID_RULES[raid.instance]);
  const { roster, hasReturned } = compose(raid.raidSize, getRoster(db, raidId), players, rules);
  return {
    ...roster,
    version: raid.rosterVersion,
    previousStartsAt: previous && hasReturned ? previous.startsAt.toISOString() : null,
  };
}

/**
 * Le même raid de la même guilde, le plus récent avant celui-ci dont les groupes sont publiés, parmi
 * ceux que l'utilisateur peut voir. « Autre » ne dit pas de quel raid il s'agit.
 */
function findPrevious(db: DbOrTx, raid: RaidRow, userId: number): RaidRow | undefined {
  if (raid.guildId === null || raid.instance === 'other') return undefined;
  const { query, isManager, isGuildmate } = raidsSeenBy(db, userId);
  return query
    .where(
      and(
        or(isManager, isGuildmate, isNotNull(signups.id)),
        eq(raids.instance, raid.instance),
        eq(raids.guildId, raid.guildId),
        eq(raids.rosterPublished, true),
        ne(raids.status, 'cancelled'),
        lt(raids.startsAt, raid.startsAt),
      ),
    )
    .orderBy(desc(raids.startsAt))
    .limit(1)
    .get()?.raid;
}

const listPlaces = (db: DbOrTx, raidId: string) =>
  db
    .select({ userId: signups.userId, role: signups.role, group: groups.position })
    .from(groupMembers)
    .innerJoin(groups, eq(groups.id, groupMembers.groupId))
    .innerJoin(signups, eq(signups.id, groupMembers.signupId))
    .where(eq(groups.raidId, raidId))
    .all();
