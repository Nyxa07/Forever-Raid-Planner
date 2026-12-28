import type { RaidDetail, RaidInput, RosterProposal, SignupInput } from '@frp/shared';
import { describe, expect, it } from 'vitest';
import { character, fakeBlizzard, fillGroups, raidInput, setup, VEILLEURS } from './helpers.ts';

const COUNT = 8;
const [WEDNESDAY, NEXT_WEDNESDAY] = ['2027-01-13T19:30:00.000Z', '2027-01-20T19:30:00.000Z'];

/** Huit joueurs de la même guilde ; le premier, son GM, crée les raids. */
async function setupProposal() {
  const numbers = Array.from({ length: COUNT }, (_, i) => i + 1);
  const accounts = Object.fromEntries(
    numbers.map((n) => [n, [character(n, { guild: VEILLEURS })]]),
  );
  const ctx = await setup(fakeBlizzard(accounts, { 1: 0 }));
  const players = await Promise.all(numbers.map((n) => ctx.login(String(n))));
  const player = (n: number) => players[n - 1] as (typeof players)[number];
  const owner = player(1);

  async function open(over: Partial<RaidInput> = {}) {
    const input = raidInput({ guildId: VEILLEURS.id, ...over });
    const created: RaidDetail = (await owner.call('POST', '/api/raids', input)).json();
    const url = `/api/raids/${created.id}`;
    const read = async (): Promise<RaidDetail> => (await owner.call('GET', url)).json();
    const idOf = async (n: number) =>
      (await read()).signups.find((s) => s.character?.id === n)?.id ?? 0;
    const signUp = async (n: number, over: Partial<SignupInput> = {}) => {
      const input = { characterId: n, spec: 'warrior-fury', attendance: 'present', ...over };
      await player(n).call('PUT', `${url}/signup`, input);
      return idOf(n);
    };
    const propose = async (): Promise<RosterProposal> =>
      (await owner.call('GET', `${url}/roster/proposal`)).json();
    /** Enregistre et publie des groupes donnés par numéros de joueurs. */
    const publish = async (numbers: number[][], published = true) => {
      const groups = await Promise.all(
        numbers.map(async (group, i) => ({
          name: `Groupe ${i + 1}`,
          signupIds: await Promise.all(group.map(idOf)),
        })),
      );
      const version = (await read()).roster?.version ?? 0;
      const roster = { groups: fillGroups(groups), bench: [], version };
      await owner.call('PUT', `${url}/roster`, roster);
      await owner.call('PUT', `${url}/publication`, { published });
    };
    return { url, read, signUp, propose, publish };
  }
  return { ...ctx, accounts, owner, player, open };
}

describe('proposition de groupes', () => {
  it('ne change rien au raid, et s’enregistre telle quelle', async () => {
    const { open, owner } = await setupProposal();
    const raid = await open();
    const [a, b, c] = [
      await raid.signUp(2, { spec: 'warrior-protection' }),
      await raid.signUp(3, { attendance: 'maybe' }),
      await raid.signUp(4),
    ];
    await raid.signUp(5, { attendance: 'absent' });
    const before = await raid.read();
    const { previousStartsAt, ...roster } = await raid.propose();
    expect(roster).toEqual({
      groups: fillGroups([{ name: 'Groupe 1', signupIds: [a, c, b] }]),
      bench: [],
      version: 0,
    });
    expect(previousStartsAt).toBeNull();
    expect(await raid.read()).toEqual(before);

    const saved = await owner.call('PUT', `${raid.url}/roster`, roster);
    expect(saved.json().roster).toEqual({ ...roster, version: 1 });
  });

  it('est réservée aux gestionnaires', async () => {
    const { open, player } = await setupProposal();
    const raid = await open();
    await raid.signUp(2);
    const res = await player(2).call('GET', `${raid.url}/roster/proposal`);
    expect(res.statusCode).toBe(403);
    expect((await player(2).call('GET', '/api/raids/inconnu/roster/proposal')).statusCode).toBe(
      404,
    );
  });

  it('rend leur groupe à ceux qui reviennent avec le même rôle', async () => {
    const { open } = await setupProposal();
    const last = await open({ startsAt: WEDNESDAY });
    for (const n of [2, 3, 4]) await last.signUp(n);
    await last.publish([[], [], [2, 3], [4]]);

    const next = await open({ startsAt: NEXT_WEDNESDAY });
    const [same, otherRole, back] = [
      await next.signUp(2),
      await next.signUp(3, { spec: 'warrior-protection' }),
      await next.signUp(4, { attendance: 'maybe' }),
    ];
    const { groups, previousStartsAt } = await next.propose();
    expect(previousStartsAt).toBe(WEDNESDAY);
    expect(groups[2]?.signupIds).toContain(same);
    expect(groups[3]?.signupIds).toContain(back);
    // Rien ne le ramène dans son ancien groupe : les règles le placent dans le premier déjà ouvert.
    expect(groups.flatMap((g) => g.signupIds)).toContain(otherRole);
  });

  it('part du dernier raid publié, du même raid et de la même guilde', async () => {
    const { open, owner } = await setupProposal();
    const compose = async (group: number, over: Partial<RaidInput>, published = true) => {
      const raid = await open(over);
      await raid.signUp(2);
      await raid.publish(
        [0, 1, 2, 3].map((i) => (i === group ? [2] : [])),
        published,
      );
      return raid;
    };
    await compose(1, { startsAt: '2027-01-11T19:30:00.000Z' });
    await compose(2, { startsAt: '2027-01-12T19:30:00.000Z' });
    // Plus récents, mais aucun ne compte.
    await compose(3, { startsAt: '2027-01-13T19:30:00.000Z' }, false);
    await compose(3, { startsAt: '2027-01-14T19:30:00.000Z', instance: 'other' });
    await compose(3, { startsAt: '2027-01-15T19:30:00.000Z', guildId: null });
    const cancelled = await compose(3, { startsAt: '2027-01-16T19:30:00.000Z' });
    await owner.call('PATCH', cancelled.url, { status: 'cancelled' });
    await compose(3, { startsAt: '2027-01-27T19:30:00.000Z' });

    const next = await open({ startsAt: NEXT_WEDNESDAY });
    const id = await next.signUp(2);
    const { groups, previousStartsAt } = await next.propose();
    expect(groups[2]?.signupIds).toEqual([id]);
    expect(previousStartsAt).toBe('2027-01-12T19:30:00.000Z');

    // Sans guilde, ou sans savoir de quel raid il s'agit, il n'y a rien à reprendre.
    for (const over of [{ guildId: null }, { instance: 'other' }] as const) {
      const other = await open({ startsAt: NEXT_WEDNESDAY, ...over });
      await other.signUp(2);
      expect((await other.propose()).previousStartsAt).toBeNull();
    }
  });

  it("ne révèle rien d'un raid que le gestionnaire ne peut pas voir", async () => {
    const { accounts, open, owner, login } = await setupProposal();
    const last = await open({ startsAt: WEDNESDAY });
    await last.signUp(2);
    await last.publish([[], [2]]);
    // Nommé quand il était de la guilde, il l'a quittée depuis.
    const next = await open({ startsAt: NEXT_WEDNESDAY });
    await next.signUp(2);
    await next.signUp(3);
    const leaver = (await next.read()).signups.find((s) => s.character?.id === 3);
    await owner.call('PUT', `${next.url}/managers/${leaver?.userId}`);
    accounts[3] = [character(3, { guild: null })];
    const outsider = await login('3');
    expect((await outsider.call('GET', last.url)).statusCode).toBe(403);
    const res = await outsider.call('GET', `${next.url}/roster/proposal`);
    expect(res.statusCode).toBe(200);
    expect(res.json().previousStartsAt).toBeNull();
    expect((await next.propose()).previousStartsAt).toBe(WEDNESDAY);
  });
});
