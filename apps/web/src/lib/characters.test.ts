import type { OwnCharacter, Role, Signup, SpecId } from '@frp/shared';
import { describe, expect, it } from 'vitest';
import { suggestedSpec } from './characters.ts';

const [WARRIOR, PRIEST, DRUID] = [1, 5, 11];
const [FURY, SHADOW, FERAL] = [256, 78, 134];
const played = (classId: number, mainTreeId: number | null, id = 1) =>
  ({ id, classId, mainTreeId }) as OwnCharacter;
const signup = (role: Role, spec: SpecId | null, characterId: number | null = 1) =>
  ({ role, spec, character: characterId && { id: characterId } }) as Signup;

describe('suggestedSpec', () => {
  it('propose la dernière spécialisation jouée, sauf inconnue ou à deux rôles', () => {
    expect(suggestedSpec(played(PRIEST, SHADOW), null)).toBe('priest-shadow');
    expect(suggestedSpec(played(DRUID, FERAL), null)).toBeNull();
    expect(suggestedSpec(played(PRIEST, null), null)).toBeNull();
  });

  it('reprend celle de l’inscription à modifier', () => {
    const mine = signup('healer', 'priest-holy');
    expect(suggestedSpec(played(PRIEST, SHADOW), mine)).toBe('priest-holy');
  });

  it('ne change jamais le rôle d’une inscription à la place du joueur', () => {
    // Inscriptions d'avant le choix de la spécialisation : seul le rôle en est connu.
    expect(suggestedSpec(played(PRIEST, SHADOW), signup('healer', null))).toBeNull();
    expect(suggestedSpec(played(PRIEST, SHADOW), signup('ranged', null))).toBe('priest-shadow');
    expect(suggestedSpec(played(DRUID, FERAL), signup('tank', null))).toBe('druid-feral-tank');
    // Autre personnage, ou personnage inscrit dont les données ont expiré.
    const mine = signup('tank', 'warrior-protection', 2);
    expect(suggestedSpec(played(WARRIOR, FURY), mine)).toBeNull();
    expect(suggestedSpec(played(WARRIOR, FURY), { ...mine, character: null })).toBeNull();
  });
});
