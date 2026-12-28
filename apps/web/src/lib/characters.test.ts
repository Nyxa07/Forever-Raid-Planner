import type { OwnCharacter } from '@frp/shared';
import { expect, it } from 'vitest';
import { lastPlayedSpec } from './characters.ts';

const [MAGE, DRUID] = [8, 11];
const played = (classId: number, mainTreeId: number | null) =>
  lastPlayedSpec({ classId, mainTreeId } as OwnCharacter);

it('retrouve la spécialisation jouée en dernier, sauf inconnue ou à deux rôles', () => {
  expect(played(MAGE, 6)).toBe('mage-frost');
  expect(played(DRUID, 573)).toBe('druid-restoration');
  expect(played(DRUID, 134)).toBeNull();
  expect(played(MAGE, null)).toBeNull();
});
