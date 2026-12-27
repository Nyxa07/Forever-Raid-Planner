import type { Character, Guild } from '@frp/shared';

/** Guildes des personnages, sans doublon et dans leur ordre : celle du plus haut niveau d'abord. */
export function guildsOf(characters: Character[]): Guild[] {
  const byId = new Map(characters.flatMap(({ guild }) => (guild ? [[guild.id, guild]] : [])));
  return [...byId.values()];
}
