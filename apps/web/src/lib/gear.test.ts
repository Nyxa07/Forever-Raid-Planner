import type { Gear } from '@frp/shared';
import { expect, it } from 'vitest';
import { averageLabel, piecesLabel } from './gear.ts';

const labels = (gear: Gear) => [averageLabel(gear), piecesLabel(gear)];

it('ne signale les pièces inconnues que s’il y en a', () => {
  const gear = { averageItemLevel: 67.6, knownItemLevels: 16, countedItems: 16, epicItems: 0 };
  expect(labels(gear)).toEqual(['ilvl 68', '']);
  expect(labels({ ...gear, epicItems: 2 })).toEqual(['ilvl 68', '2 épiques']);
  expect(labels({ ...gear, knownItemLevels: 15, epicItems: 1 })).toEqual([
    'ilvl ≈ 68',
    '15/16 pièces connues, 1 épique',
  ]);
  expect(labels({ ...gear, averageItemLevel: null, knownItemLevels: 0 })).toEqual([
    'ilvl inconnu',
    '0/16 pièces connues',
  ]);
});
