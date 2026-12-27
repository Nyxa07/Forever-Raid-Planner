import { fromParisInput, toParisInput } from '@frp/shared';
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
