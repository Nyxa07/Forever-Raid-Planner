import type { Guild, GuildMember, OwnCharacter, OwnGuild } from '@frp/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  guildToOpen,
  raidGuildsOf,
  rankChoices,
  ranksOf,
  rememberGuild,
  searchMembers,
} from './guilds.ts';

describe('guildes proposées pour un raid', () => {
  const guild = (id: number, canCreateRaids = true): OwnGuild => ({
    id,
    name: `Guilde ${id}`,
    canCreateRaids,
  });
  const [a, b, refused] = [guild(9), guild(2), guild(4, false)];
  const characters = [null, refused, a, b, a].map((guild) => ({ guild }) as OwnCharacter);

  it('liste une fois chacune, celle du premier personnage en tête, sans celles que son rang refuse', () => {
    expect(raidGuildsOf(characters)).toEqual({ offered: [a, b], refused: [refused] });
  });

  it("garde celle du raid modifié, même refusée ou d'ailleurs", () => {
    expect(raidGuildsOf(characters, refused)).toEqual({ offered: [refused, a, b], refused: [] });
    const elsewhere = { id: 7, name: 'Ailleurs' };
    expect(raidGuildsOf(characters, elsewhere)).toEqual({
      offered: [elsewhere, a, b],
      refused: [refused],
    });
  });
});

describe('rangs', () => {
  const members = [5, 0, null, 1, 5].map((rank, id) => ({ id, rank }) as GuildMember);
  const ranks = (...args: Parameters<typeof rankChoices>) =>
    rankChoices(...args).map(({ rank }) => rank);

  it('regroupe les membres par rang, du GM au dernier, sans les rangs inconnus', () => {
    expect(ranksOf(members).map(({ rank, holders }) => [rank, holders.map((m) => m.id)])).toEqual([
      [0, [1]],
      [1, [3]],
      [5, [0, 4]],
    ]);
  });

  it("propose les rangs portés et celui déjà choisi, sans permettre de s'exclure", () => {
    expect(ranks(members, 1)).toEqual([0, 1, 5]);
    expect(ranks(members, 3)).toEqual([0, 1, 3, 5]);
    expect(ranks(members, null)).toEqual([0, 1, 5]);
    expect(ranks(members, 1, 1)).toEqual([1, 5]);
  });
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

describe('guilde ouverte par défaut', () => {
  const guild = (id: number): Guild => ({ id, name: `Guilde ${id}` });
  const [a, b, left] = [guild(5), guild(9), guild(7)];
  afterEach(() => vi.unstubAllGlobals());

  it("est la dernière consultée sur l'appareil, tant que le joueur en est membre", () => {
    const stored = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => stored.set(key, value),
    });
    expect(guildToOpen([a, b])).toBe(a);
    rememberGuild(b);
    expect(guildToOpen([a, b])).toBe(b);
    rememberGuild(left);
    expect(guildToOpen([a, b])).toBe(a);
  });
});
