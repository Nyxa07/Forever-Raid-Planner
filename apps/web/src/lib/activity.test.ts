import { describe, expect, it } from 'vitest';
import { weekRows } from './activity.ts';

describe('raids par semaine', () => {
  const rows = weekRows([
    { start: '2026-12-30', planned: 0, cancelled: 0 },
    { start: '2026-12-23', planned: 4, cancelled: 1 },
    { start: '2026-12-16', planned: 1, cancelled: 0 },
    { start: '2026-12-09', planned: 1, cancelled: 1 },
    { start: '2026-12-02', planned: 2, cancelled: 2 },
  ]);

  it('dit combien étaient prévus, et combien parmi eux ont été annulés', () => {
    expect(rows.map((row) => [row.label, row.value])).toEqual([
      ["Cette semaine, jusqu'ici", 'Aucun raid'],
      ['23–29 déc.', '4 prévus, dont 1 annulé'],
      ['16–22 déc.', '1 prévu'],
      ['9–15 déc.', '1 prévu, annulé'],
      ['2–8 déc.', '2 prévus, tous annulés'],
    ]);
  });

  it('mesure chaque semaine à la plus chargée, les annulés à part', () => {
    expect(rows.map((row) => row.shares)).toEqual([
      [0, 0],
      [0.75, 0.25],
      [0.25, 0],
      [0, 0.25],
      [0, 0.5],
    ]);
  });
});
