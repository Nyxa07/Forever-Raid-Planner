import type { RaidSummary } from '@frp/shared';
import { describe, expect, it } from 'vitest';
import { agendaOf, formatDay, formatPeriod } from './agenda.ts';

const raid = (id: string, startsAt: string) => ({ id, startsAt }) as RaidSummary;
const ids = (raids: RaidSummary[]) => raids.map(({ id }) => id);
/** Lundi 28 décembre 2026 à midi : la semaine en cours a commencé le mercredi 23. */
const NOW = Date.parse('2026-12-28T11:00:00.000Z');

describe('agendaOf', () => {
  it('coupe les semaines entre mardi et mercredi', () => {
    const { periods } = agendaOf(
      [raid('mardi', '2026-12-29T19:30:00.000Z'), raid('mercredi', '2026-12-30T19:30:00.000Z')],
      NOW,
    );
    expect(periods.map(({ from, to, name }) => [from, to, name])).toEqual([
      ['2026-12-23', '2026-12-29', 'Cette semaine'],
      ['2026-12-30', '2027-01-05', 'Semaine prochaine'],
    ]);
    expect(periods.map(({ days }) => days.map((day) => ids(day.raids)))).toEqual([
      [[], [], [], [], [], [], ['mardi']],
      [['mercredi'], [], [], [], [], [], []],
    ]);
  });

  it("range un raid au jour de Paris, et ceux d'un même jour par heure", () => {
    const { periods } = agendaOf(
      [
        raid('soir', '2026-12-30T19:30:00.000Z'),
        raid('minuit', '2026-12-29T23:30:00.000Z'),
        raid('après-midi', '2026-12-30T13:00:00.000Z'),
      ],
      NOW,
    );
    expect(periods[1]?.days[0]).toMatchObject({ date: '2026-12-30' });
    expect(ids(periods[1]?.days[0]?.raids ?? [])).toEqual(['minuit', 'après-midi', 'soir']);
  });

  it("marque comme passé un raid dont l'heure est venue", () => {
    const { periods } = agendaOf(
      [raid('commencé', '2026-12-28T11:00:00.000Z'), raid('imminent', '2026-12-28T11:01:00.000Z')],
      NOW,
    );
    expect(periods[0]?.days[5]?.raids).toMatchObject([
      { id: 'commencé', isPast: true },
      { id: 'imminent', isPast: false },
    ]);
  });

  it('garde les raids passés de la semaine en cours, et rend les plus anciens à part', () => {
    const { periods, older } = agendaOf(
      [
        raid('mercredi dernier', '2026-12-23T19:30:00.000Z'),
        raid('mardi dernier', '2026-12-22T19:30:00.000Z'),
        raid('début décembre', '2026-12-02T19:30:00.000Z'),
      ],
      NOW,
    );
    expect(periods).toHaveLength(1);
    expect(ids(periods[0]?.days[0]?.raids ?? [])).toEqual(['mercredi dernier']);
    expect(ids(older)).toEqual(['mardi dernier', 'début décembre']);
  });

  it("désigne aujourd'hui à l'heure de Paris", () => {
    const raids = [raid('mardi', '2026-12-29T19:30:00.000Z')];
    const todayAt = (now: string) =>
      agendaOf(raids, Date.parse(now)).periods.flatMap(({ days }) =>
        days.filter((day) => day.isToday).map((day) => day.date),
      );
    expect(todayAt('2026-12-28T22:59:00.000Z')).toEqual(['2026-12-28']);
    expect(todayAt('2026-12-28T23:00:00.000Z')).toEqual(['2026-12-29']);
  });

  it('réunit les semaines sans raid qui se suivent', () => {
    const { periods } = agendaOf(
      [raid('bientôt', '2026-12-28T19:30:00.000Z'), raid('loin', '2027-01-21T19:30:00.000Z')],
      NOW,
    );
    expect(periods.map(({ from, to, name, days }) => [from, to, name, days.length])).toEqual([
      ['2026-12-23', '2026-12-29', 'Cette semaine', 7],
      ['2026-12-30', '2027-01-19', null, 0],
      ['2027-01-20', '2027-01-26', null, 7],
    ]);
  });

  it('réunit aussi la semaine en cours, sans la nommer', () => {
    const { periods } = agendaOf([raid('loin', '2027-01-06T19:30:00.000Z')], NOW);
    expect(periods.map(({ from, to, name, days }) => [from, to, name, days.length])).toEqual([
      ['2026-12-23', '2027-01-05', null, 0],
      ['2027-01-06', '2027-01-12', null, 7],
    ]);
  });

  it('montre la semaine en cours même sans raid à venir', () => {
    const { periods } = agendaOf([raid('ancien', '2026-12-02T19:30:00.000Z')], NOW);
    expect(periods).toEqual([
      { from: '2026-12-23', to: '2026-12-29', name: 'Cette semaine', days: [] },
    ]);
  });

  it("garde sept jours par semaine au changement d'heure", () => {
    const { periods } = agendaOf(
      [raid('été', '2027-03-30T18:30:00.000Z')],
      Date.parse('2027-03-24T11:00:00.000Z'),
    );
    expect(periods).toHaveLength(1);
    expect(ids(periods[0]?.days[6]?.raids ?? [])).toEqual(['été']);
  });
});

it('écrit les dates à la française', () => {
  const period = (from: string, to: string) =>
    formatPeriod({ from, to, name: null, days: [] }).replace(/\s/g, ' ');
  expect(period('2026-12-23', '2026-12-29')).toBe('23–29 déc.');
  expect(period('2026-12-30', '2027-01-05')).toBe('30 déc. 2026 – 5 janv. 2027');
  expect(period('2027-01-27', '2027-02-02')).toBe('27 janv. – 2 févr.');
  expect(period('2027-09-01', '2027-09-07')).toBe('1er–7 sept.');
  expect(formatDay('2027-01-01')).toBe('ven. 1er');
  expect(formatDay('2027-01-13')).toBe('mer. 13');
});
