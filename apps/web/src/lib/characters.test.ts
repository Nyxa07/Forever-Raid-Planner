import { type OwnCharacter, type Signup, SPECS, type SpecId } from '@frp/shared';
import { describe, expect, it } from 'vitest';
import { suggestedSpec } from './characters.ts';

const [WARRIOR, PRIEST, DRUID] = [1, 5, 11];
const [FURY, SHADOW, FERAL] = [256, 78, 134];
const played = (classId: number, mainTreeId: number | null, id = 1) =>
  ({ id, classId, mainTreeId }) as OwnCharacter;
const signup = (spec: SpecId, characterId = 1) =>
  ({ spec, role: SPECS[spec].role, character: { id: characterId } }) as Signup;

describe('suggestedSpec', () => {
  it('propose la dernière spécialisation jouée, sauf inconnue ou à deux rôles', () => {
    expect(suggestedSpec(played(PRIEST, SHADOW), null)).toBe('priest-shadow');
    expect(suggestedSpec(played(DRUID, FERAL), null)).toBeNull();
    expect(suggestedSpec(played(PRIEST, null), null)).toBeNull();
  });

  it('reprend celle de l’inscription à modifier', () => {
    expect(suggestedSpec(played(PRIEST, SHADOW), signup('priest-holy'))).toBe('priest-holy');
  });

  it('ne change jamais le rôle d’une inscription à la place du joueur', () => {
    // Autre personnage, ou personnage inscrit dont les données ont expiré.
    const mine = signup('warrior-protection', 2);
    expect(suggestedSpec(played(DRUID, FERAL), mine)).toBe('druid-feral-tank');
    expect(suggestedSpec(played(WARRIOR, FURY), mine)).toBeNull();
    expect(suggestedSpec(played(WARRIOR, FURY), { ...mine, character: null })).toBeNull();
  });
});
