import { type Roster, SPEC_IDS, type SpecId } from '@frp/shared';
import { describe, expect, it } from 'vitest';
import { compose, type Player } from '../src/raids/compose.ts';
import { CLASS, DEFAULT_RULES, type Profile, type Rules, rulesFor } from '../src/raids/rules.ts';

const TANK = 'warrior-protection';
const HEALER = 'priest-holy';
const DPS = 'mage-frost';

const player = (signupId: number, spec: SpecId = DPS, over: Partial<Player> = {}): Player => ({
  signupId,
  spec,
  maybe: false,
  previousGroup: null,
  ...over,
});
/** `count` joueurs identiques, numérotés à partir de `from`. */
const many = (from: number, count: number, ...as: [SpecId?, Partial<Player>?]) =>
  Array.from({ length: count }, (_, i) => player(from + i, ...as));

const empty = (raidSize: number): Roster => ({
  groups: Array.from({ length: Math.ceil(raidSize / 5) }, (_, i) => ({
    name: `Groupe ${i + 1}`,
    signupIds: [],
  })),
  bench: [],
});
const NO_RULES: Rules = {
  counts: { tank: { min: 0, max: 40 }, healer: { min: 0, max: 40 } },
  spread: {},
  together: {},
};
const propose = (
  raidSize: number,
  players: Player[],
  { roster = empty(raidSize), rules = NO_RULES } = {},
) => {
  const { bench, groups } = compose(raidSize, roster, players, rules).roster;
  return { bench, groups: groups.map((g) => g.signupIds) };
};
const groupOf = (groups: number[][], id: number) => groups.findIndex((ids) => ids.includes(id));

describe('places', () => {
  it('garde les groupes déjà composés, avec leur nom et leur ordre', () => {
    const roster = {
      groups: [
        { name: 'Alpha', signupIds: [3, 1] },
        { name: 'Groupe 2', signupIds: [] },
      ],
      bench: [],
    };
    const players = [1, 3, 4].map((id) => player(id));
    expect(compose(10, roster, players, NO_RULES).roster).toEqual({
      groups: [
        { name: 'Alpha', signupIds: [3, 1, 4] },
        { name: 'Groupe 2', signupIds: [] },
      ],
      bench: [],
    });
  });

  it('fait entrer les remplaçants s’il reste une place, après les joueurs à placer', () => {
    const roster = empty(5);
    roster.groups[0] = { name: 'Groupe 1', signupIds: [1, 2] };
    roster.bench = [4, 3];
    expect(propose(5, many(1, 7), { roster })).toEqual({
      groups: [[1, 2, 5, 6, 7]],
      bench: [4, 3],
    });
    const { bench, groups } = propose(5, many(1, 6), { roster });
    expect(groups).toEqual([[1, 2, 5, 6, 3]]);
    expect(bench).toEqual([4]);
    // Même s'il était là la dernière fois, ou si son rôle manque.
    const wanted = player(3, HEALER, { previousGroup: 0 });
    const counts = { ...NO_RULES.counts, healer: { min: 1, max: 1 } };
    const all = [...many(1, 2), wanted, ...many(4, 4)];
    expect(propose(5, all, { roster, rules: { ...NO_RULES, counts } }).bench).toEqual([4, 3]);
    // Un remplaçant sûr de venir passe avant un « peut-être ».
    const unsure = [...many(1, 5), player(8, DPS, { maybe: true })];
    expect(propose(5, unsure, { roster })).toEqual({ groups: [[1, 2, 5, 3, 4]], bench: [8] });
  });

  it('rend à chacun son groupe de la dernière fois, tant qu’il y reste une place', () => {
    const returning = many(1, 6, DPS, { previousGroup: 1 });
    const { bench, groups } = propose(10, [...returning, player(7, TANK)]);
    expect(groups[1]).toEqual([1, 2, 3, 4, 5]);
    expect(groups[0]).toEqual(expect.arrayContaining([6, 7]));
    expect(bench).toEqual([]);
  });

  it('dit si quelqu’un a vraiment retrouvé son groupe', () => {
    const returning = [player(1, DPS, { previousGroup: 1 })];
    const hasReturned = (raidSize: number, roster = empty(raidSize)) =>
      compose(raidSize, roster, returning, NO_RULES).hasReturned;
    expect(hasReturned(10)).toBe(true);
    // Ce groupe n'existe plus dans un raid plus petit, ou le gestionnaire a déjà placé ce joueur.
    expect(hasReturned(5)).toBe(false);
    expect(propose(5, returning).groups).toEqual([[1]]);
    const placed = empty(10);
    placed.groups[0] = { name: 'Groupe 1', signupIds: [1] };
    expect(hasReturned(10, placed)).toBe(false);
  });

  it('place les « peut-être » après les présents, même de retour, et le surplus en remplaçant', () => {
    const maybe = player(1, TANK, { maybe: true, previousGroup: 0 });
    const { bench, groups } = propose(10, [maybe, ...many(2, 9), player(11), player(12)]);
    expect(groups.flat()).not.toContain(1);
    expect(groups.map((g) => g.length)).toEqual([5, 5]);
    expect(bench).toEqual([12, 1]);
    expect(propose(10, [maybe, ...many(2, 9)]).groups[0]).toContain(1);
  });

  it('ne dépasse ni la taille du raid, ni cinq joueurs par groupe', () => {
    expect(propose(12, many(1, 15)).groups.map((g) => g.length)).toEqual([5, 5, 2]);
    // Un groupe que le gestionnaire a fait déborder prend une place ailleurs.
    const roster = empty(10);
    roster.groups[0] = { name: 'Plein', signupIds: [1, 2, 3, 4, 5, 6] };
    const { bench, groups } = propose(10, many(1, 12), { roster });
    expect(groups.map((g) => g.length)).toEqual([6, 4]);
    expect(bench).toHaveLength(2);
  });

  it('remplit les premiers groupes plutôt que de disperser un petit effectif', () => {
    const few = [...many(1, 2, TANK), ...many(3, 4, HEALER), ...many(7, 3)];
    const rules = rulesFor(20);
    expect(propose(20, few, { rules }).groups.map((g) => g.length > 0)).toEqual([
      true,
      true,
      false,
      false,
    ]);
  });
});

describe('nombre conseillé', () => {
  const counts = { tank: { min: 1, max: 1 }, healer: { min: 1, max: 2 } };
  const rules = { ...NO_RULES, counts };

  it('passe les tanks et soigneurs qui manquent avant les DPS, ceux en trop après', () => {
    const players = [...many(1, 3), ...many(4, 2, TANK), ...many(6, 3, HEALER), player(9)];
    const { bench, groups } = propose(5, players, { rules });
    expect(groups[0]?.toSorted()).toEqual([1, 2, 3, 4, 6]);
    expect(bench).toEqual([7, 9, 5, 8]);
  });

  it('compte ceux qui ont déjà une place', () => {
    const roster = empty(5);
    roster.groups[0] = { name: 'Groupe 1', signupIds: [1] };
    const players = [player(1, TANK), player(2, TANK), ...many(3, 4)];
    expect(propose(5, players, { roster, rules }).bench).toEqual([2]);
  });
});

describe('règles par défaut', () => {
  const byDefault = (raidSize: number, players: Player[]) =>
    propose(raidSize, players, { rules: rulesFor(raidSize) });

  it('donne à chaque tank un paladin et un démoniste, et sépare tanks et soigneurs', () => {
    const { groups } = byDefault(20, [
      ...many(1, 10),
      ...many(11, 2, TANK),
      ...many(13, 4, HEALER),
      ...many(17, 2, 'paladin-retribution'),
      ...many(19, 2, 'warlock-destruction'),
    ]);
    const withTank = groups.filter((g) => g.includes(11) || g.includes(12));
    expect(withTank).toHaveLength(2);
    for (const group of withTank) {
      expect(group.filter((id) => id === 17 || id === 18)).toHaveLength(1);
      expect(group.filter((id) => id === 19 || id === 20)).toHaveLength(1);
    }
    for (const group of groups) {
      expect(group.filter((id) => id >= 13 && id <= 16)).toHaveLength(1);
    }
  });

  it('met les chamans près des soigneurs', () => {
    const { groups } = byDefault(10, [
      ...many(1, 6),
      ...many(7, 2, HEALER),
      ...many(9, 2, 'shaman-elemental'),
    ]);
    expect(new Set([groupOf(groups, 7), groupOf(groups, 8)]).size).toBe(2);
    expect(new Set([groupOf(groups, 9), groupOf(groups, 10)]).size).toBe(2);
  });

  it('met un prêtre Ombre, et lui seul, près d’un tank', () => {
    const tank = player(7, TANK, { previousGroup: 1 });
    const joinsTank = (spec: SpecId) =>
      groupOf(byDefault(10, [player(1, spec), ...many(2, 5), tank]).groups, 1) === 1;
    expect(joinsTank('priest-shadow')).toBe(true);
    expect(joinsTank('priest-discipline')).toBe(false);
  });

  it('met la mêlée près d’un chasseur, quelle que soit la classe', () => {
    const others = [...many(2, 5), player(7, 'hunter-survival', { previousGroup: 1 })];
    const joinsHunter = (spec: SpecId) =>
      groupOf(byDefault(10, [player(1, spec), ...others]).groups, 1) === 1;
    expect(joinsHunter('druid-feral-melee')).toBe(true);
    expect(joinsHunter('rogue-combat')).toBe(true);
    expect(joinsHunter('druid-balance')).toBe(false);
    expect(joinsHunter('druid-restoration')).toBe(false);
  });

  it('adaptent les nombres conseillés à la taille du raid', () => {
    expect(rulesFor(10).counts).toEqual({ tank: { min: 2, max: 2 }, healer: { min: 2, max: 3 } });
    expect(rulesFor(20).counts).toEqual({ tank: { min: 2, max: 2 }, healer: { min: 4, max: 5 } });
    expect(rulesFor(25).counts).toEqual({ tank: { min: 2, max: 3 }, healer: { min: 5, max: 7 } });
    expect(rulesFor(40).counts).toEqual({ tank: { min: 2, max: 3 }, healer: { min: 8, max: 12 } });
  });

  it('se changent une à une pour un raid', () => {
    const byDefault = rulesFor(20);
    const tank: Profile = { role: 'tank' };
    const fearWard = { who: tank, near: { classIds: [CLASS.shaman] }, weight: 30 };
    const healers = { ...DEFAULT_RULES.spread.healers, weight: 0 };
    const changed = rulesFor(20, {
      counts: { tank: { min: 3, max: 4 } },
      spread: { healers },
      together: { fearWard },
    });
    expect(changed).toEqual({
      counts: { ...byDefault.counts, tank: { min: 3, max: 4 } },
      spread: { ...byDefault.spread, healers },
      together: { ...byDefault.together, fearWard },
    });
  });
});

describe('règles données', () => {
  it('suit des règles qu’il ne connaît pas ; contraires, le plus grand total l’emporte', () => {
    // Les deux premiers veulent le même voisin, mais doivent se séparer.
    const pair: Profile = { specs: ['warrior-fury'] };
    const near = { classIds: [CLASS.hunter] };
    const players = [...many(1, 2, 'warrior-fury'), player(3, 'hunter-survival'), ...many(4, 7)];
    const together = (apart: number, close: number) => {
      const spread = { pair: { who: pair, weight: apart } };
      const rules = { ...NO_RULES, spread, together: { pair: { who: pair, near, weight: close } } };
      const { groups } = propose(10, players, { rules });
      return groupOf(groups, 1) === groupOf(groups, 2);
    };
    expect(together(10, 5)).toBe(false);
    expect(together(5, 10)).toBe(true);
  });

  it('donne toujours le même résultat', () => {
    const players = Array.from({ length: 40 }, (_, i) =>
      player(i + 1, SPEC_IDS[(i * 5) % SPEC_IDS.length]),
    );
    const rules = rulesFor(40);
    expect(propose(40, players, { rules })).toEqual(propose(40, players, { rules }));
  });
});
