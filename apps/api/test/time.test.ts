import { formatParis, fromParisInput, toParisInput } from '@frp/shared';
import { expect, it } from 'vitest';

it.each([
  ['2027-01-13T20:30', '2027-01-13T19:30:00.000Z'],
  ['2027-07-13T20:30', '2027-07-13T18:30:00.000Z'],
  // Dimanche du passage à l'heure d'été, juste avant et juste après.
  ['2027-03-28T01:59', '2027-03-28T00:59:00.000Z'],
  ['2027-03-28T03:00', '2027-03-28T01:00:00.000Z'],
])('convertit %s (Paris) dans les deux sens', (local, iso) => {
  expect(fromParisInput(local)).toBe(iso);
  expect(toParisInput(iso)).toBe(local);
});

it('écrit le premier du mois à la française', () => {
  expect(formatParis('2027-01-01T19:30:00.000Z')).toBe('vendredi 1er janvier à 20:30');
  expect(formatParis('2027-01-21T19:30:00.000Z')).toBe('jeudi 21 janvier à 20:30');
});
