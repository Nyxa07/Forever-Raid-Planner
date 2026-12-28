import type { Attendance, RaidDetail, Role, Roster, Signup, SpecId } from '@frp/shared';
import { describe, expect, it } from 'vitest';
import {
  canComplete,
  countByRole,
  inviteList,
  membersOf,
  movePlayer,
  placeOf,
  renameGroup,
  unplacedSignups,
  withoutUnavailable,
} from './roster.ts';

const roster: Roster = {
  groups: [
    { name: 'Groupe 1', signupIds: [1, 2] },
    { name: 'Groupe 2', signupIds: [3] },
  ],
  bench: [4],
};

const SPEC_OF: Record<Role, SpecId> = {
  tank: 'warrior-protection',
  healer: 'priest-holy',
  melee: 'warrior-fury',
  ranged: 'mage-frost',
};

function signup(id: number, role: Role = 'melee', attendance: Attendance = 'present'): Signup {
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
    spec: SPEC_OF[role],
    role,
    attendance,
    comment: '',
    sheetVisible: false,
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
  it('renomme un groupe, sauf avec un nom vide ou inchangé', () => {
    expect(renameGroup(roster, 1, ' Alpha ').groups.map((g) => g.name)).toEqual([
      'Groupe 1',
      'Alpha',
    ]);
    expect(renameGroup(roster, 1, '  ')).toBe(roster);
    expect(renameGroup(roster, 1, 'Groupe 2')).toBe(roster);
  });
});

describe('inscrits', () => {
  it('ne propose pas de placer un absent', () => {
    const signups = [signup(8, 'melee', 'absent'), signup(9, 'melee', 'maybe')];
    expect(unplacedSignups(roster, signups).map((s) => s.id)).toEqual([9]);
  });

  it('écarte ceux qui se sont retirés ou sont devenus absents', () => {
    const signups = [signup(1), signup(3, 'tank', 'absent'), signup(4, 'melee', 'maybe')];
    expect(withoutUnavailable(roster, signups)).toEqual({
      groups: [
        { name: 'Groupe 1', signupIds: [1] },
        { name: 'Groupe 2', signupIds: [] },
      ],
      bench: [4],
    });
  });

  it('se complète tant qu’il reste un joueur à placer, ou une place pour un remplaçant', () => {
    const raid = (raidSize: number, ...ids: number[]) =>
      ({ raidSize, signups: ids.map((id) => signup(id)) }) as RaidDetail;
    expect(canComplete(roster, raid(3, 1, 2, 3, 4, 9))).toBe(true);
    expect(canComplete(roster, raid(3, 1, 2, 3, 4))).toBe(false);
    expect(canComplete(roster, raid(5, 1, 2, 3, 4))).toBe(true);
    expect(canComplete({ ...roster, bench: [] }, raid(5, 1, 2, 3))).toBe(false);
  });

  it('range par rôle les joueurs à placer', () => {
    const signups = [signup(6, 'ranged'), signup(7), signup(8, 'healer'), signup(9, 'tank')];
    expect(unplacedSignups(roster, signups).map((s) => s.id)).toEqual([9, 8, 7, 6]);
  });

  it("range un groupe par rôle, puis dans son ordre, et ignore un joueur qui s'est retiré", () => {
    const signups = [signup(1), signup(2), signup(3, 'healer'), signup(4, 'tank')];
    expect(membersOf(signups, [2, 7, 1, 3, 4]).map((s) => s.id)).toEqual([4, 3, 2, 1]);
  });

  it('compte par rôle', () => {
    expect(countByRole([signup(1, 'tank'), signup(2), signup(3)])).toEqual({
      tank: 1,
      healer: 0,
      melee: 2,
      ranged: 0,
    });
  });

  it('liste un nom complet par ligne, sans les personnages inconnus', () => {
    expect(inviteList([signup(1), { ...signup(2), character: null }, signup(3)])).toBe(
      'Perso 1\nPerso 3',
    );
  });
});
