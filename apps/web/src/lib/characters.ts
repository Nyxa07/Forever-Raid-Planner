import {
  type CharacterSheet,
  type OwnCharacter,
  type Signup,
  SPECS,
  type SpecId,
  specsOf,
} from '@frp/shared';
import { queryOptions } from '@tanstack/react-query';
import { api } from './api.ts';

export const charactersQuery = queryOptions({
  queryKey: ['characters'],
  queryFn: () => api<OwnCharacter[]>('/characters'),
});

/**
 * Spécialisation à proposer pour ce personnage : celle de l'inscription `mine`, sinon la dernière jouée.
 * null si elle est inconnue, permet deux rôles ou changerait celui de `mine` : au joueur de choisir.
 */
export function suggestedSpec(
  { id, classId, mainTreeId }: OwnCharacter,
  mine: Signup | null,
): SpecId | null {
  if (mine?.spec && mine.character?.id === id) return mine.spec;
  const [spec, other] = specsOf(classId).filter((candidate) => {
    const { treeId, role } = SPECS[candidate];
    return treeId === mainTreeId && (!mine || role === mine.role);
  });
  return spec && !other ? spec : null;
}

export const sheetQuery = (characterId: number) =>
  queryOptions({
    queryKey: ['sheet', characterId],
    queryFn: () => api<CharacterSheet>(`/characters/${characterId}/sheet`),
    staleTime: 15 * 60_000,
  });
