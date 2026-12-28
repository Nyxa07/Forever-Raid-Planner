import type { Character, Guild, GuildMember } from '@frp/shared';
import { expect, it } from 'vitest';
import { guildsOf, searchMembers } from './guilds.ts';

it('liste chaque guilde une fois, celle du premier personnage en tête', () => {
  const [a, b]: [Guild, Guild] = [
    { id: 9, name: 'Veilleurs' },
    { id: 2, name: 'Rivaux' },
  ];
  const characters = [null, a, b, a].map((guild) => ({ guild }) as Character);
  expect(guildsOf(characters)).toEqual([a, b]);
});

it('cherche dans le nom, la classe, la spécialisation et les métiers, sans les accents', () => {
  const member = (fullName: string, className: string, specialization?: string, job?: string) =>
    ({
      fullName,
      className,
      sheet: specialization ? { specialization, professions: job ? [job] : [] } : null,
    }) as GuildMember;
  const members = [
    member('Élowën Aubépine', 'Prêtre', 'Sacré', 'Enchantement'),
    member('Borin Hachegrise', 'Guerrier', 'Fureur', 'Forge'),
    member('Anatole Petitpas', 'Voleur'),
  ];
  const found = (search: string) =>
    searchMembers(members, search).map((m) => m.fullName.split(' ')[0]);
  expect(found('  ')).toEqual(['Élowën', 'Borin', 'Anatole']);
  expect(found('elowen')).toEqual(['Élowën']);
  expect(found('PRETRE sacre')).toEqual(['Élowën']);
  expect(found('forge')).toEqual(['Borin']);
  expect(found('voleur')).toEqual(['Anatole']);
  expect(found('forge sacré')).toEqual([]);
});
