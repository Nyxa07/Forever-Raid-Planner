import type { Character, CharacterSheet } from '@frp/shared';
import { queryOptions } from '@tanstack/react-query';
import { api } from './api.ts';

export const charactersQuery = queryOptions({
  queryKey: ['characters'],
  queryFn: () => api<Character[]>('/characters'),
});

export const sheetQuery = (characterId: number) =>
  queryOptions({
    queryKey: ['sheet', characterId],
    queryFn: () => api<CharacterSheet>(`/characters/${characterId}/sheet`),
    staleTime: 15 * 60_000,
  });
