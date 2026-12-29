import { describe, expect, it } from 'vitest';
import type { Db } from '../src/db/index.ts';
import { characters } from '../src/db/schema.ts';
import { runMaintenance } from '../src/maintenance.ts';
import { LOG_DAYS } from '../src/raids/history.ts';
import { fakeBlizzard, fillGroups, setupRaid } from './helpers.ts';

const START = new Date('2027-01-13T19:30:00Z');
const later = (hours: number) => new Date(START.getTime() + hours * 3_600_000);
const maintain = (db: Db, at: Date) =>
  runMaintenance({
    db,
    blizzard: fakeBlizzard(),
    fetchItemLevels: async () => new Map(),
    now: () => at,
    onError: () => {},
  });
const runsOf = (db: Db) => db.query.raidRuns.findMany();
const playersOf = (db: Db) => db.query.raidRunPlayers.findMany();

/** Le joueur 2 dans le deuxième groupe, 3 remplaçant, 4 à placer, 5 absent. */
async function composedRaid() {
  const ctx = await setupRaid();
  const [two, three, four, five] = [
    await ctx.join(2),
    await ctx.join(3, { attendance: 'maybe' }),
    await ctx.join(4, { spec: 'warrior-protection' }),
    await ctx.join(5, { attendance: 'absent' }),
  ];
  const empty = { name: 'Groupe 1', signupIds: [] };
  const saveRoster = async (signupIds: number[], bench: number[]) => {
    const version = (await ctx.read(ctx.owner)).roster?.version;
    const groups = fillGroups([empty, { name: 'Groupe 2', signupIds }]);
    const res = await ctx.owner.call('PUT', `${ctx.url}/roster`, { groups, bench, version });
    expect(res.statusCode).toBe(200);
  };
  await saveRoster([two.signupId], [three.signupId]);
  const atStart = [
    {
      userId: two.userId,
      characterId: 2,
      spec: 'warrior-fury',
      attendance: 'present',
      placement: 'group',
    },
    { userId: three.userId, attendance: 'maybe', placement: 'bench', groupPosition: null },
    { userId: four.userId, spec: 'warrior-protection', placement: 'unplaced' },
    { userId: five.userId, attendance: 'absent', placement: 'unplaced' },
  ];
  return { ...ctx, two, three, saveRoster, atStart };
}

describe('journal', () => {
  it('garde chaque changement de réponse ou de spécialisation, et le retrait', async () => {
    const { clock, db, join, signup, url } = await setupRaid();
    const player = await join(2);
    await signup(player, 2, { comment: 'En retard' });
    clock.now = new Date('2027-01-11T12:00:00Z');
    await signup(player, 2, { attendance: 'maybe' });
    await signup(player, 2, { attendance: 'maybe', spec: 'warrior-protection' });
    await player.call('DELETE', `${url}/signup`);
    await player.call('DELETE', `${url}/signup`);
    await signup(player, 2);
    const log = await db.query.signupLog.findMany();
    expect(log.map((l) => [l.attendance, l.spec, l.at.toISOString().slice(0, 10)])).toEqual([
      ['present', 'warrior-fury', '2027-01-10'],
      ['maybe', 'warrior-fury', '2027-01-11'],
      ['maybe', 'warrior-protection', '2027-01-11'],
      [null, null, '2027-01-11'],
      ['present', 'warrior-fury', '2027-01-11'],
    ]);
    expect(new Set(log.map((l) => l.userId))).toEqual(new Set([player.userId]));
  });

  it('garde chaque changement de date, de statut ou de publication', async () => {
    const { db, owner, url } = await setupRaid();
    await owner.call('PATCH', url, { title: 'Nouveau titre' });
    await owner.call('PATCH', url, { startsAt: later(24).toISOString() });
    await owner.call('PUT', `${url}/publication`, { published: true });
    await owner.call('PUT', `${url}/publication`, { published: true });
    await owner.call('PATCH', url, { status: 'cancelled' });
    const log = await db.query.raidLog.findMany();
    expect(log.map((l) => [l.startsAt, l.status, l.rosterPublished])).toEqual([
      [START, 'open', false],
      [later(24), 'open', false],
      [later(24), 'open', true],
      [later(24), 'cancelled', true],
    ]);
  });
});

describe("copie à l'heure du raid", () => {
  it('copie une seule fois, par l’entretien, les inscrits et leur place', async () => {
    const { db, atStart } = await composedRaid();
    await maintain(db, later(-1));
    expect(await runsOf(db)).toEqual([]);
    await maintain(db, later(5));
    await maintain(db, later(29));
    expect(await runsOf(db)).toMatchObject([
      { startsAt: START, instance: 'hyjal-summit', raidSize: 20, rosterPublished: false },
    ]);
    expect(await playersOf(db)).toMatchObject(atStart);
    expect((await playersOf(db))[0]?.groupPosition).toBe(1);
  });

  it('garde les groupes d’avant un changement fait après l’heure du raid', async () => {
    const { clock, db, owner, url, two, three, saveRoster, atStart } = await composedRaid();
    clock.now = later(1);
    await saveRoster([three.signupId], [two.signupId]);
    await owner.call('PUT', `${url}/publication`, { published: true });
    await owner.call('PATCH', url, { raidSize: 5, status: 'cancelled' });
    await maintain(db, later(5));
    expect(await runsOf(db)).toMatchObject([{ raidSize: 20, rosterPublished: false }]);
    expect(await playersOf(db)).toMatchObject(atStart);
  });

  it('copie chaque date d’un raid déplacé après son heure', async () => {
    const { clock, db, owner, url, signup, two } = await composedRaid();
    clock.now = later(24);
    await owner.call('PATCH', url, { startsAt: later(168).toISOString() });
    await signup(two, 2, { attendance: 'absent' });
    await maintain(db, later(169));
    const runs = await runsOf(db);
    expect(runs.map((run) => run.startsAt)).toEqual([START, later(168)]);
    const answers = (await playersOf(db)).filter((p) => p.userId === two.userId);
    expect(answers).toMatchObject([
      { runId: runs[0]?.id, attendance: 'present' },
      { runId: runs[1]?.id, attendance: 'absent' },
    ]);
  });

  it('ne copie pas un raid annulé avant son heure', async () => {
    const { db, owner, url } = await composedRaid();
    await owner.call('PATCH', url, { status: 'cancelled' });
    await maintain(db, later(5));
    expect(await runsOf(db)).toEqual([]);
  });
});

it('garde les copies sans limite, sans le personnage effacé, et les journaux deux ans', async () => {
  const { db, atStart } = await composedRaid();
  await maintain(db, later(5));
  expect((await playersOf(db)).map((p) => p.characterId)).toEqual([2, 3, 4, 5]);
  expect(await db.query.signupLog.findMany()).toHaveLength(4);

  await maintain(db, later((LOG_DAYS + 1) * 24));
  expect(await db.select().from(characters)).toEqual([]);
  expect(await runsOf(db)).toHaveLength(1);
  expect(await playersOf(db)).toMatchObject(
    atStart.map((player) => ({ ...player, characterId: null })),
  );
  expect(await db.query.signupLog.findMany()).toEqual([]);
  expect(await db.query.raidLog.findMany()).toEqual([]);
});
