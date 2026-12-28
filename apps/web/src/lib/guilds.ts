import type { Character, Guild, GuildDetail, GuildMember } from '@frp/shared';
import { queryOptions } from '@tanstack/react-query';
import { api } from './api.ts';

export const guildsQuery = queryOptions({
  queryKey: ['guilds'],
  queryFn: () => api<GuildDetail[]>('/guilds'),
  // Lire une guilde pour la première fois prend une minute ou deux : suivre l'arrivée des fiches.
  refetchInterval: ({ state }) => (state.data?.some((guild) => guild.syncing) ? 5_000 : false),
});

/** Guildes des personnages, sans doublon et dans leur ordre : celle du plus haut niveau d'abord. */
export function guildsOf(characters: Character[]): Guild[] {
  const byId = new Map(characters.flatMap(({ guild }) => (guild ? [[guild.id, guild]] : [])));
  return [...byId.values()];
}

const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

/** Membres dont le nom, la classe, la spécialisation ou un métier contient chaque mot cherché. */
export function searchMembers(members: GuildMember[], search: string): GuildMember[] {
  const words = plain(search).split(/\s+/).filter(Boolean);
  return members.filter(({ fullName, className, sheet }) => {
    const text = plain(
      [fullName, className, sheet?.specialization, ...(sheet?.professions ?? [])].join(' '),
    );
    return words.every((word) => text.includes(word));
  });
}
