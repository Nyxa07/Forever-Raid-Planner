import type { Character, Guild } from '@frp/shared';
import { expect, it } from 'vitest';
import { guildsOf } from './guilds.ts';

it('liste chaque guilde une fois, celle du premier personnage en tête', () => {
  const [a, b]: [Guild, Guild] = [
    { id: 9, name: 'Veilleurs' },
    { id: 2, name: 'Rivaux' },
  ];
  const characters = [null, a, b, a].map((guild) => ({ guild }) as Character);
  expect(guildsOf(characters)).toEqual([a, b]);
});
