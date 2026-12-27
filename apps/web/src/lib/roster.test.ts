import type { Attendance, Role, Roster, Signup } from '@frp/shared';
import { describe, expect, it } from 'vitest';
import {
  addGroup,
  countByRole,
  inviteList,
  membersOf,
  movePlayer,
  placeOf,
  removeGroup,
  renameGroup,
  unplacedSignups,
} from './roster.ts';

const roster: Roster = {
  groups: [
    { name: 'Groupe 1', signupIds: [1, 2] },
    { name: 'Groupe 2', signupIds: [3] },
  ],
  bench: [4],
};

function signup(id: number, role: Role = 'dps', attendance: Attendance = 'present'): Signup {
  return {
    id,
    userId: id,
    playerName: `Joueur ${id}`,
    character: {
      id,
      fullName: `Perso ${id}`,
      level: 60,
      classId: 1,
      className: 'Guerrier',
      raceName: 'Orc',
      faction: 'HORDE',
      rulesetName: null,
      guild: null,
    },
    role,
    attendance,
    comment: '',
    updatedAt: '2026-12-27T12:00:00.000Z',
  };
}

describe('placeOf', () => {
  it('distingue groupe, remplaçants et joueurs à placer', () => {
    expect(placeOf(roster, 3)).toBe(1);
    expect(placeOf(roster, 4)).toBe('bench');
    expect(placeOf(roster, 9)).toBe('unplaced');
  });
});

describe('movePlayer', () => {
  it("change de groupe en fin de liste, sans toucher à l'ordre des autres", () => {
    const next = movePlayer(roster, 1, 1);
    expect(next.groups.map((group) => group.signupIds)).toEqual([[2], [3, 1]]);
    expect(roster.groups[0]?.signupIds).toEqual([1, 2]);
  });

  it('place un joueur qui ne figurait nulle part', () => {
    expect(movePlayer(roster, 9, 'bench').bench).toEqual([4, 9]);
  });

  it('retire un joueur de la répartition', () => {
    const next = movePlayer(roster, 4, 'unplaced');
    expect(next.bench).toEqual([]);
    expect(placeOf(next, 4)).toBe('unplaced');
  });

  it('rend la même répartition quand le joueur est déjà là', () => {
    expect(movePlayer(roster, 1, 0)).toBe(roster);
    expect(movePlayer(roster, 9, 'unplaced')).toBe(roster);
  });
});

describe('groupes', () => {
  it('ajoute un groupe vide avec le premier nom libre', () => {
    expect(addGroup(roster).groups.at(-1)).toEqual({ name: 'Groupe 3', signupIds: [] });
    expect(addGroup(removeGroup(roster, 0)).groups.at(-1)?.name).toBe('Groupe 1');
  });

  it('renomme un groupe, sauf avec un nom vide ou inchangé', () => {
    expect(renameGroup(roster, 1, ' Alpha ').groups.map((g) => g.name)).toEqual([
      'Groupe 1',
      'Alpha',
    ]);
    expect(renameGroup(roster, 1, '  ')).toBe(roster);
    expect(renameGroup(roster, 1, 'Groupe 2')).toBe(roster);
  });

  it('supprime un groupe et remet ses joueurs à placer', () => {
    const next = removeGroup(roster, 0);
    expect(next.groups.map((g) => g.name)).toEqual(['Groupe 2']);
    expect(
      unplacedSignups(
        next,
        [1, 2, 3, 4].map((id) => signup(id)),
      ).map((s) => s.id),
    ).toEqual([1, 2]);
  });
});

describe('inscrits', () => {
  it('ne propose pas de placer un absent', () => {
    const signups = [signup(8, 'dps', 'absent'), signup(9, 'dps', 'maybe')];
    expect(unplacedSignups(roster, signups).map((s) => s.id)).toEqual([9]);
  });

  it("garde l'ordre du groupe et ignore un joueur qui s'est retiré", () => {
    expect(membersOf([signup(1), signup(2)], [2, 7, 1]).map((s) => s.id)).toEqual([2, 1]);
  });

  it('compte par rôle', () => {
    expect(countByRole([signup(1, 'tank'), signup(2), signup(3)])).toEqual({
      tank: 1,
      healer: 0,
      dps: 2,
    });
  });

  it('liste un nom complet par ligne, sans les personnages inconnus', () => {
    expect(inviteList([signup(1), { ...signup(2), character: null }, signup(3)])).toBe(
      'Perso 1\nPerso 3',
    );
  });
});
