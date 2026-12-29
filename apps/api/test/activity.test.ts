import type {
  Attendance,
  GuildActivity,
  PlayerActivity,
  RaidInput,
  SignupInput,
} from '@frp/shared';
import { describe, expect, it } from 'vitest';
import {
  character,
  fakeBlizzard,
  fillGroups,
  type Player,
  raidInput,
  setup,
  VEILLEURS,
} from './helpers.ts';

/** Dimanche : la semaine en cours a commencé le mercredi 3 mars, la plus ancienne montrée le 13 janvier. */
const TODAY = new Date('2027-03-07T12:00:00Z');
const HOUR_MS = 3_600_000;

type Answers = Record<number, Partial<SignupInput>>;

/**
 * Chaque compte n, de 1 à 6, possède le personnage n, membre des Veilleurs. Le 1 en est le GM, le 6 est
 * prêtre et les autres guerriers.
 */
async function setupActivity() {
  const numbers = [1, 2, 3, 4, 5, 6];
  const accounts = Object.fromEntries(
    numbers.map((n) => [n, [character(n, { guild: VEILLEURS, classId: n === 6 ? 5 : 1 })]]),
  );
  const blizzard = fakeBlizzard(
    accounts,
    Object.fromEntries(numbers.map((n) => [n, n === 1 ? 0 : 9])),
  );
  const ctx = await setup(blizzard);
  const { clock } = ctx;
  clock.now = TODAY;
  // Dès maintenant : ouverte à la date d'un vieux raid, une session aurait expiré depuis.
  const players = new Map<number, Player>();
  for (const n of numbers) players.set(n, await ctx.login(String(n)));
  const as = (n: number) => players.get(n) as Player;

  /** Fait une action tant d'heures avant (ou après) une date, puis revient à aujourd'hui. */
  const at = async <T>(date: string, hours: number, action: () => Promise<T>): Promise<T> => {
    clock.now = new Date(Date.parse(date) + hours * HOUR_MS);
    try {
      return await action();
    } finally {
      clock.now = TODAY;
    }
  };
  const signup = (url: string, n: number, over: Partial<SignupInput> = {}) =>
    as(n).call('PUT', `${url}/signup`, {
      characterId: n,
      spec: n === 6 ? 'priest-holy' : 'warrior-fury',
      attendance: 'present',
      ...over,
    });
  /** Raid de la guilde créé trois jours avant, ou à une autre heure, avec ces réponses ; renvoie son adresse. */
  const raid = (
    startsAt: string,
    answers: Answers = {},
    over: Partial<RaidInput> = {},
    hoursBefore = 72,
  ) =>
    at(startsAt, -hoursBefore, async () => {
      const input = raidInput({ startsAt, guildId: VEILLEURS.id, ...over });
      const created = await as(1).call('POST', '/api/raids', input);
      expect(created.statusCode).toBe(201);
      const url = `/api/raids/${created.json().id}`;
      for (const [n, answer] of Object.entries(answers)) {
        expect((await signup(url, Number(n), answer)).statusCode).toBe(200);
      }
      return url;
    });
  const cancel = async (url: string) => {
    const res = await as(1).call('PATCH', url, { status: 'cancelled' });
    expect(res.statusCode).toBe(200);
  };

  const guildActivity = async (n = 2): Promise<GuildActivity> => {
    const res = await as(n).call('GET', `/api/guilds/${VEILLEURS.id}/activity`);
    expect(res.statusCode).toBe(200);
    return res.json();
  };
  const playerActivity = async (n = 2): Promise<PlayerActivity> => {
    const res = await as(n).call('GET', '/api/me/activity');
    expect(res.statusCode).toBe(200);
    return res.json();
  };
  return { ...ctx, accounts, as, at, signup, raid, cancel, guildActivity, playerActivity };
}

/** Les semaines où un raid était prévu : leur début, les prévus et les annulés. */
const busyWeeks = ({ weeks }: GuildActivity) =>
  weeks.filter((w) => w.planned > 0).map((w) => [w.start, w.planned, w.cancelled]);

it('compte les raids passés des 8 dernières semaines, du mercredi au mardi, annulés compris', async () => {
  const { at, cancel, guildActivity, raid } = await setupActivity();
  // Mardi à 23 h 59 heure de Paris, puis mercredi à minuit.
  await raid('2027-01-12T22:59:00Z');
  await raid('2027-01-12T23:00:00Z');
  const called = await raid('2027-02-17T19:30:00Z');
  await at('2027-02-17T19:30:00Z', -5, () => cancel(called));
  await raid('2027-02-23T19:30:00Z');
  await raid('2027-03-07T11:59:00Z');
  await raid('2027-03-07T19:30:00Z');

  const activity = await guildActivity();
  expect(activity.weeks.map((w) => w.start)).toEqual([
    '2027-03-03',
    '2027-02-24',
    '2027-02-17',
    '2027-02-10',
    '2027-02-03',
    '2027-01-27',
    '2027-01-20',
    '2027-01-13',
  ]);
  expect(busyWeeks(activity)).toEqual([
    ['2027-03-03', 1, 0],
    ['2027-02-17', 2, 1],
    ['2027-01-13', 1, 0],
  ]);
});

it('compte un raid pour la guilde à laquelle il était réservé à son heure', async () => {
  const { as, at, cancel, guildActivity, raid } = await setupActivity();
  const patch = (url: string, body: object) => async () => {
    expect((await as(1).call('PATCH', url, body)).statusCode).toBe(200);
  };
  await raid('2027-03-03T19:30:00Z', {}, { guildId: null });
  // Réservé trop tard, puis ouvert trop tard.
  const reserved = await raid('2027-02-24T19:30:00Z', {}, { guildId: null });
  await at('2027-02-24T19:30:00Z', 1, patch(reserved, { guildId: VEILLEURS.id }));
  const opened = await raid('2027-02-17T19:30:00Z');
  await at('2027-02-17T19:30:00Z', 1, patch(opened, { guildId: null }));
  const openedThenCancelled = await raid('2027-02-10T19:30:00Z');
  await at('2027-02-10T19:30:00Z', 1, patch(openedThenCancelled, { guildId: null }));
  await cancel(openedThenCancelled);

  expect(busyWeeks(await guildActivity())).toEqual([
    ['2027-02-17', 1, 0],
    ['2027-02-10', 1, 1],
  ]);
});

it('compte un raid décalé une seule fois, à sa date actuelle, une fois son heure passée', async () => {
  const { as, at, guildActivity, raid } = await setupActivity();
  const move = (url: string, startsAt: string) => async () => {
    expect((await as(1).call('PATCH', url, { startsAt })).statusCode).toBe(200);
  };
  const before = await raid('2027-01-20T19:30:00Z');
  await at('2027-01-20T19:30:00Z', -5, move(before, '2027-01-27T19:30:00Z'));
  const after = await raid('2027-02-03T19:30:00Z');
  await at('2027-02-03T19:30:00Z', 1, move(after, '2027-02-10T19:30:00Z'));
  const toCome = await raid('2027-02-17T19:30:00Z');
  await at('2027-02-17T19:30:00Z', 1, move(toCome, '2027-03-10T19:30:00Z'));

  expect(busyWeeks(await guildActivity())).toEqual([
    ['2027-02-10', 1, 0],
    ['2027-01-27', 1, 0],
  ]);
});

it("ne montre l'activité d'une guilde qu'à ses membres actuels, quel que soit leur rang", async () => {
  const { accounts, as, guildActivity, login, raid } = await setupActivity();
  await raid('2027-03-03T19:30:00Z', { 3: {} });
  expect(busyWeeks(await guildActivity(6))).toHaveLength(1);

  accounts[3] = [character(3, { guild: null })];
  await login('3');
  const [left, unknown] = [
    await as(3).call('GET', `/api/guilds/${VEILLEURS.id}/activity`),
    await as(2).call('GET', '/api/guilds/404/activity'),
  ];
  for (const res of [left, unknown]) {
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({ code: 'not_found', message: 'Guilde introuvable' });
  }
});

it('dit combien de raids non annulés il compte, et sur combien de semaines', async () => {
  const { cancel, guildActivity, raid } = await setupActivity();
  expect(await guildActivity()).toMatchObject({ raids: 0, raidWeeks: 0 });
  await raid('2027-02-24T19:30:00Z');
  await raid('2027-02-25T19:30:00Z', {}, { instance: 'onyxia' });
  await raid('2027-02-10T19:30:00Z');
  await cancel(await raid('2027-02-11T19:30:00Z'));
  await cancel(await raid('2027-01-27T19:30:00Z'));
  expect(await guildActivity()).toMatchObject({ raids: 3, raidWeeks: 2 });
});

it("donne le remplissage moyen par instance, d'après les inscrits présents à l'heure du raid", async () => {
  const { as, at, cancel, guildActivity, raid } = await setupActivity();
  const present = (...numbers: number[]): Answers =>
    Object.fromEntries(numbers.map((n) => [n, {}]));
  const small = { instance: 'barrow-deeps', raidSize: 5 } as const;
  const url = await raid('2027-02-24T19:30:00Z', present(1, 2, 3, 4), small);
  // Changer la taille après coup ne change pas ce qui était prévu.
  await at('2027-02-24T19:30:00Z', 1, () => as(1).call('PATCH', url, { raidSize: 10 }));
  const undecided = { 4: { attendance: 'maybe' }, 5: { attendance: 'absent' } } as const;
  await raid('2027-02-25T19:30:00Z', { ...present(1, 2), ...undecided }, small);
  await raid('2027-02-26T19:30:00Z', present(1, 2, 3, 4, 5, 6), { raidSize: 5 });
  await cancel(await raid('2027-02-27T19:30:00Z', present(1), small));

  expect((await guildActivity()).fill).toEqual([
    { instance: 'barrow-deeps', raids: 2, average: expect.closeTo(0.6) },
    { instance: 'hyjal-summit', raids: 1, average: expect.closeTo(1.2) },
  ]);
});

it('compte les raids qui avaient moins de tanks ou de soigneurs que conseillé', async () => {
  const { cancel, guildActivity, raid } = await setupActivity();
  const tank = { spec: 'warrior-protection' } as const;
  // Pour 5 places, un tank et un soigneur ; pour 10, deux de chaque.
  await raid('2027-02-24T19:30:00Z', { 1: tank, 6: {} }, { raidSize: 5 });
  await raid('2027-02-25T19:30:00Z', { 1: tank, 2: {} }, { raidSize: 10 });
  const unsure = { ...tank, attendance: 'maybe' } as const;
  await raid('2027-02-26T19:30:00Z', { 1: tank, 2: unsure }, { raidSize: 10 });
  await cancel(await raid('2027-02-27T19:30:00Z', {}, { raidSize: 10 }));

  expect((await guildActivity()).shortages).toEqual({ tank: 2, healer: 2 });
});

describe('noyau régulier', () => {
  const names = ({ core }: GuildActivity) => core?.members.map(({ name }) => name);

  it('réunit les membres inscrits présents au moins 3 des 4 dernières semaines avec un raid', async () => {
    const { accounts, cancel, guildActivity, login, raid } = await setupActivity();
    // Trop ancienne : seules comptent les quatre dernières semaines où la guilde a eu un raid.
    await raid('2027-01-20T19:30:00Z', { 3: {}, 6: {} });
    await raid('2027-01-27T19:30:00Z', { 2: {}, 3: {}, 4: {}, 5: {} });
    await raid('2027-02-03T19:30:00Z', { 2: {}, 3: {}, 4: { attendance: 'maybe' }, 5: {} });
    // Semaine sans raid tenu : elle ne pénalise personne.
    await cancel(await raid('2027-02-10T19:30:00Z', { 4: {} }));
    // Deux raids le même soir : un seul suffit, et deux ne comptent pas double.
    await raid('2027-02-17T19:30:00Z', { 2: {}, 4: {} });
    await raid('2027-02-17T19:30:00Z', { 5: {}, 4: {} });
    await raid('2027-03-03T19:30:00Z', { 2: {}, 5: { attendance: 'absent' }, 6: {} });
    const activity = await guildActivity();
    expect(names(activity)).toEqual(['Joueur2', 'Joueur5']);
    // Ni taux, ni nombre de semaines : le noyau ne classe personne.
    expect(Object.keys(activity.core?.members[0] ?? {})).toEqual(['userId', 'name']);

    accounts[5] = [character(5, { guild: null })];
    await login('5');
    expect(names(await guildActivity())).toEqual(['Joueur2']);
  });

  it('attend quatre semaines avec un raid non annulé', async () => {
    const { cancel, guildActivity, raid } = await setupActivity();
    await raid('2027-02-03T19:30:00Z', { 2: {} });
    await raid('2027-02-10T19:30:00Z', { 2: {} });
    await raid('2027-02-17T19:30:00Z', { 2: {} });
    const last = await raid('2027-02-24T19:30:00Z');
    expect(names(await guildActivity())).toEqual(['Joueur2']);
    await cancel(last);
    expect((await guildActivity()).core).toBeNull();
  });

  it('remonte avant le bilan pour une guilde qui raide une semaine sur deux', async () => {
    const { guildActivity, raid } = await setupActivity();
    await raid('2026-12-23T19:30:00Z', { 3: {} });
    // Un mardi : sa semaine a commencé le mercredi 6, une de plus que le bilan.
    await raid('2027-01-12T19:30:00Z', { 2: {}, 3: {} });
    await raid('2027-01-20T19:30:00Z', { 2: {}, 3: {} });
    await raid('2027-02-03T19:30:00Z', { 2: {} });
    await raid('2027-02-17T19:30:00Z');
    // Celui de la semaine en cours reste à venir.
    await raid('2027-03-08T19:30:00Z', { 3: {} });
    const activity = await guildActivity();
    expect(activity.core).toEqual({
      since: '2027-01-06',
      members: [{ userId: expect.any(Number), name: 'Joueur2' }],
    });
    // Le reste garde sa période.
    expect(activity.raids).toBe(3);
  });

  it('dit combien de semaines de raids a eues en tout une guilde qui en a moins de quatre', async () => {
    const { guildActivity, raid } = await setupActivity();
    await raid('2026-11-04T19:30:00Z', { 2: {} });
    await raid('2027-02-10T19:30:00Z', { 2: {} });
    await raid('2027-02-24T19:30:00Z', { 2: {} });
    expect(await guildActivity()).toMatchObject({ raids: 2, raidWeeks: 3, core: null });
  });

  it("ne montre pas celui d'une guilde sans raid non annulé depuis huit semaines", async () => {
    const { cancel, guildActivity, raid } = await setupActivity();
    for (const day of ['2026-12-16', '2026-12-23', '2026-12-30', '2027-01-12']) {
      await raid(`${day}T19:30:00Z`, { 2: {} });
    }
    await cancel(await raid('2027-02-24T19:30:00Z', { 2: {} }));
    expect((await guildActivity()).core).toBeNull();
    // Elle reprend : son noyau revient avec elle.
    await raid('2027-03-03T19:30:00Z', { 2: {} });
    expect((await guildActivity()).core).toMatchObject({ since: '2026-12-23' });
  });

  it('garde le même à chaque semaine d’une guilde qui raide une semaine sur trois', async () => {
    const { clock, guildActivity, raid } = await setupActivity();
    for (const day of ['2026-12-02', '2026-12-23', '2027-01-13', '2027-02-03']) {
      await raid(`${day}T19:30:00Z`, { 2: {}, 3: {} });
    }
    await raid('2027-02-24T19:30:00Z', { 2: {} });
    // De la fin de la semaine du raid à la veille du suivant.
    for (const today of ['2027-03-02', '2027-03-09', '2027-03-16']) {
      clock.now = new Date(`${today}T19:00:00Z`);
      expect((await guildActivity()).core).toMatchObject({
        since: '2026-12-23',
        members: [{ name: 'Joueur2' }, { name: 'Joueur3' }],
      });
    }
  });

  it('suit les mêmes règles pour les raids plus anciens que le bilan', async () => {
    const { as, at, cancel, guildActivity, raid } = await setupActivity();
    const patch = async (url: string, date: string, body: object) => {
      const res = await at(date, 1, () => as(1).call('PATCH', url, body));
      expect(res.statusCode).toBe(200);
    };
    await raid('2026-10-14T19:30:00Z', { 2: {}, 3: {} });
    // Réservé à la guilde à son heure, puis ouvert à tous.
    const opened = await raid('2026-10-28T19:30:00Z', { 2: {}, 3: {} });
    await patch(opened, '2026-10-28T19:30:00Z', { guildId: null });
    // Décalé une fois son heure passée : il ne compte qu'à sa nouvelle date.
    const moved = await raid('2026-11-04T19:30:00Z', { 2: {}, 4: {} });
    await patch(moved, '2026-11-04T19:30:00Z', { startsAt: '2026-11-11T19:30:00Z' });
    // Aucune de ces semaines ne compte : ouvert puis réservé trop tard, ou annulé après son heure.
    const reserved = await raid('2026-11-18T19:30:00Z', { 4: {} }, { guildId: null });
    await patch(reserved, '2026-11-18T19:30:00Z', { guildId: VEILLEURS.id });
    const cancelled = await raid('2026-11-25T19:30:00Z', { 4: {} });
    await patch(cancelled, '2026-11-25T19:30:00Z', { status: 'cancelled' });
    await cancel(await raid('2026-12-02T19:30:00Z', { 4: {} }));
    await raid('2027-03-03T19:30:00Z', { 3: {}, 4: {} });
    const activity = await guildActivity();
    expect(activity.core?.since).toBe('2026-10-14');
    expect(names(activity)).toEqual(['Joueur2', 'Joueur3']);
  });
});

describe('mon activité', () => {
  it('compte ses raids, ouverts compris, par instance, par personnage et par rôle', async () => {
    const { accounts, as, at, cancel, login, playerActivity, raid } = await setupActivity();
    accounts[2]?.push(character(20, { classId: 5 }));
    await login('2');
    const tank = { spec: 'warrior-protection' } as const;
    const healer = { characterId: 20, spec: 'priest-holy' } as const;
    const onyxia = { instance: 'onyxia', guildId: null } as const;
    await raid('2027-02-10T19:30:00Z', { 2: tank });
    await raid('2027-02-24T19:30:00Z', { 2: healer }, onyxia);
    const moved = await raid('2027-02-24T19:30:00Z', { 2: tank });
    await at('2027-02-24T19:30:00Z', 1, () =>
      as(1).call('PATCH', moved, { startsAt: '2027-03-03T19:30:00Z' }),
    );
    // Rien de cela ne compte : absent, indécis, annulé, trop ancien ou à venir.
    await raid('2027-02-17T19:30:00Z', { 2: { attendance: 'absent' } });
    await raid('2027-02-18T19:30:00Z', { 2: { attendance: 'maybe' } });
    await cancel(await raid('2027-02-19T19:30:00Z', { 2: {} }));
    await raid('2027-01-10T19:30:00Z', { 2: {} });
    await raid('2027-03-08T19:30:00Z', { 2: {} });

    expect(await playerActivity(2)).toMatchObject({
      raids: 3,
      byInstance: [
        { instance: 'hyjal-summit', raids: 2 },
        { instance: 'onyxia', raids: 1 },
      ],
      byCharacter: [
        { character: { id: 2, fullName: 'Perso2 Test' }, classId: 1, raids: 2 },
        { character: { id: 20, fullName: 'Perso20 Test' }, classId: 5, raids: 1 },
      ],
      byRole: [
        { role: 'tank', raids: 2 },
        { role: 'healer', raids: 1 },
      ],
    });
    expect(await playerActivity(3)).toMatchObject({ raids: 0, byInstance: [] });
  });

  it('garde un personnage effacé sous sa classe', async () => {
    const { accounts, login, playerActivity, raid } = await setupActivity();
    accounts[2]?.push(character(20, { classId: 5 }));
    await login('2');
    await raid('2027-02-10T19:30:00Z', { 2: {} });
    await raid('2027-02-17T19:30:00Z', { 2: { spec: 'warrior-protection' } });
    await raid('2027-02-24T19:30:00Z', { 2: { characterId: 20, spec: 'priest-holy' } });
    accounts[2] = [character(21, { classId: 8 })];
    await login('2');
    expect(await playerActivity()).toMatchObject({
      raids: 3,
      byCharacter: [
        { character: null, classId: 1, raids: 2 },
        { character: null, classId: 5, raids: 1 },
      ],
    });
  });

  it('ne dit la place dans les groupes que s’ils étaient publiés à l’heure du raid', async () => {
    const { as, at, playerActivity, raid } = await setupActivity();
    /** Place le joueur 2 une heure avant, et publie les groupes tant d'heures avant ou après. */
    const compose = async (startsAt: string, place: 'group' | 'bench' | null, publish: number) => {
      const url = await raid(startsAt, { 2: {} });
      const { signups, roster } = (await as(1).call('GET', url)).json();
      const ids = [signups[0].id];
      const groups = fillGroups([{ name: 'Groupe 1', signupIds: place === 'group' ? ids : [] }]);
      const body = { groups, bench: place === 'bench' ? ids : [], version: roster.version };
      const saved = await at(startsAt, -1, () => as(1).call('PUT', `${url}/roster`, body));
      expect(saved.statusCode).toBe(200);
      await at(startsAt, publish, () =>
        as(1).call('PUT', `${url}/publication`, { published: true }),
      );
    };
    await compose('2027-02-10T19:30:00Z', 'group', -1);
    await compose('2027-02-11T19:30:00Z', 'group', -1);
    await compose('2027-02-12T19:30:00Z', 'bench', -1);
    await compose('2027-02-13T19:30:00Z', null, -1);
    await compose('2027-02-14T19:30:00Z', 'group', 1);

    const { raids, placed } = await playerActivity();
    expect(raids).toBe(5);
    expect(placed).toEqual({ raids: 4, group: 2, bench: 1 });
  });

  describe('désistements', () => {
    async function setupChanges() {
      const ctx = await setupActivity();
      const { as, at, raid, signup } = ctx;
      type Change = [hoursBefore: number, answer: Attendance | null];
      /** Inscrit présent le joueur 2, qui change ensuite d'avis ; null pour un retrait. */
      const change = async (startsAt: string, ...changes: Change[]) => {
        const url = await raid(startsAt, { 2: {} });
        for (const [hours, attendance] of changes) {
          const res = await at(startsAt, -hours, () =>
            attendance ? signup(url, 2, { attendance }) : as(2).call('DELETE', `${url}/signup`),
          );
          expect(res.statusCode).toBe(200);
        }
        return url;
      };
      /** Déplace le raid tant d'heures avant (ou après) une date. */
      const move = async (url: string, startsAt: string, date: string, hours: number) => {
        const res = await at(date, hours, () => as(1).call('PATCH', url, { startsAt }));
        expect(res.statusCode).toBe(200);
      };
      return { ...ctx, change, move };
    }

    it('compte qui était présent dans les 24 heures, et ne l’est plus à l’heure du raid', async () => {
      const { change, playerActivity } = await setupChanges();
      await change('2027-02-03T19:30:00Z', [2, null]);
      await change('2027-02-04T19:30:00Z', [23, 'absent']);
      await change('2027-02-05T19:30:00Z', [20, 'maybe'], [3, 'absent']);
      await change('2027-02-06T19:30:00Z', [30, 'absent'], [10, 'present'], [1, null]);
      expect(await playerActivity()).toMatchObject({ raids: 0, lateWithdrawals: 4 });
    });

    it('ignore qui a prévenu plus tôt, est revenu ou hésite, et un raid annulé ou à venir', async () => {
      const { cancel, change, playerActivity } = await setupChanges();
      await change('2027-02-10T19:30:00Z', [25, 'absent']);
      await change('2027-02-11T19:30:00Z', [5, null], [4, 'present']);
      await change('2027-02-12T19:30:00Z', [2, 'maybe']);
      await change('2027-02-13T19:30:00Z', [30, 'maybe'], [2, null]);
      await cancel(await change('2027-02-14T19:30:00Z', [2, null]));
      await change('2027-03-07T13:00:00Z', [3, null]);
      expect(await playerActivity()).toMatchObject({ raids: 1, lateWithdrawals: 0 });
    });

    it('part de la date actuelle d’un raid décalé', async () => {
      const { as, at, change, move, playerActivity } = await setupChanges();
      // Retiré deux heures avant la première date, une semaine avant l'actuelle.
      const early = await change('2027-02-03T19:30:00Z', [2, null]);
      await move(early, '2027-02-10T19:30:00Z', '2027-02-03T19:30:00Z', 1);
      expect(await playerActivity()).toMatchObject({ raids: 0, lateWithdrawals: 0 });

      const late = await change('2027-02-17T19:30:00Z');
      await move(late, '2027-02-24T19:30:00Z', '2027-02-17T19:30:00Z', 1);
      await at('2027-02-24T19:30:00Z', -2, () => as(2).call('DELETE', `${late}/signup`));
      expect(await playerActivity()).toMatchObject({ raids: 0, lateWithdrawals: 1 });
    });

    it('n’en compte aucun pour un raid décalé moins de 24 heures avant sa date actuelle', async () => {
      const { as, at, change, move, playerActivity } = await setupChanges();
      const withdraw = async (url: string, date: string, hours: number) => {
        const res = await at(date, -hours, () => as(2).call('DELETE', `${url}/signup`));
        expect(res.statusCode).toBe(200);
      };
      // Avancé de deux jours, la veille : la nouvelle date ne va pas au joueur.
      const advanced = await change('2027-02-06T19:30:00Z');
      await move(advanced, '2027-02-04T19:30:00Z', '2027-02-04T19:30:00Z', -23);
      await withdraw(advanced, '2027-02-04T19:30:00Z', 20);
      expect(await playerActivity()).toMatchObject({ raids: 0, lateWithdrawals: 0 });

      // Retiré trois jours avant la première date, qui était encore la bonne.
      const warned = await change('2027-02-13T19:30:00Z', [71, null]);
      await move(warned, '2027-02-11T19:30:00Z', '2027-02-11T19:30:00Z', -22);
      expect(await playerActivity()).toMatchObject({ raids: 0, lateWithdrawals: 0 });

      // Reporté au lendemain une fois son heure passée.
      const postponed = await change('2027-02-17T19:30:00Z');
      await move(postponed, '2027-02-18T19:30:00Z', '2027-02-17T19:30:00Z', 1);
      await withdraw(postponed, '2027-02-18T19:30:00Z', 2);
      expect(await playerActivity()).toMatchObject({ raids: 0, lateWithdrawals: 0 });
    });

    it('ne prend pour un décalage tardif ni une création, ni un changement de statut ou de publication', async () => {
      const { as, at, move, playerActivity, raid } = await setupChanges();
      /** Clôt, rouvre et publie le raid dans ses dernières heures, puis le joueur 2 se retire. */
      const changeThenWithdraw = async (url: string, date: string) => {
        const patch = (status: string) => () => as(1).call('PATCH', url, { status });
        const publish = () => as(1).call('PUT', `${url}/publication`, { published: true });
        const withdraw = () => as(2).call('DELETE', `${url}/signup`);
        const steps = [patch('closed'), patch('open'), publish, withdraw];
        for (const [index, step] of steps.entries()) {
          expect((await at(date, index - 6, step)).statusCode).toBe(200);
        }
      };
      const createdLate = await raid('2027-02-10T19:30:00Z', { 2: {} }, {}, 20);
      await changeThenWithdraw(createdLate, '2027-02-10T19:30:00Z');
      expect(await playerActivity()).toMatchObject({ raids: 0, lateWithdrawals: 1 });

      const movedInTime = await raid('2027-02-20T19:30:00Z', { 2: {} });
      await move(movedInTime, '2027-02-19T19:30:00Z', '2027-02-19T19:30:00Z', -25);
      await changeThenWithdraw(movedInTime, '2027-02-19T19:30:00Z');
      expect(await playerActivity()).toMatchObject({ raids: 0, lateWithdrawals: 2 });
    });
  });
});
