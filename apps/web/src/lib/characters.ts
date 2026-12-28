import { type CharacterSheet, type OwnCharacter, SPECS, type SpecId, specsOf } from '@frp/shared';
import { queryOptions } from '@tanstack/react-query';
import { api } from './api.ts';

export const charactersQuery = queryOptions({
  queryKey: ['characters'],
  queryFn: () => api<OwnCharacter[]>('/characters'),
});

/** Spécialisation jouée en dernier ; null si elle est inconnue ou permet deux rôles. */
export function lastPlayedSpec({ classId, mainTreeId }: OwnCharacter): SpecId | null {
  const [spec, other] = specsOf(classId).filter((id) => SPECS[id].treeId === mainTreeId);
  return spec && !other ? spec : null;
}

export const sheetQuery = (characterId: number) =>
  queryOptions({
    queryKey: ['sheet', characterId],
    queryFn: () => api<CharacterSheet>(`/characters/${characterId}/sheet`),
    staleTime: 15 * 60_000,
  });
