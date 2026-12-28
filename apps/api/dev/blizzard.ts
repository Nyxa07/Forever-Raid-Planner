import { MIN_SHEET_LEVEL } from '@frp/shared';
import type { BlizzardClient } from '../src/blizzard/client.ts';
import { FICTIONAL, GUILD_GUESTS, itemOf, PLAYERS, RECRUIT, sheetOf } from './players.ts';

const isFictional = (value: string) => value.startsWith(FICTIONAL);

const players = new Map(PLAYERS.map((player) => [player.bnetId, player]));
const known = new Map(
  [...PLAYERS, { characters: [RECRUIT, ...GUILD_GUESTS], sheet: 'shown' }].flatMap(
    ({ characters, sheet }) =>
      characters.map((character) => [character.slug, { character, sheet }]),
  ),
);
/** Tous ont joué pour la dernière fois au lancement du serveur. */
const LAST_PLAYED_AT = new Date();

function playerFor(token: string) {
  const player = players.get(token);
  if (!player) throw new Error('joueur fictif inconnu');
  return player;
}

/**
 * Répond pour les joueurs fictifs, et laisse le vrai client répondre pour les autres. La connexion
 * passe par `loginPage`, où l'on choisit qui être.
 */
export function withFictionalPlayers(real: BlizzardClient, loginPage: string): BlizzardClient {
  return {
    authorizeUrl: (state) => `${loginPage}?${new URLSearchParams({ state })}`,

    exchangeCode: async (code) => (isFictional(code) ? code : real.exchangeCode(code)),

    async account(token) {
      if (!isFictional(token)) return real.account(token);
      const { bnetId, battletag } = playerFor(token);
      return { id: bnetId, battletag };
    },

    async accountCharacters(token) {
      if (isFictional(token)) return { characters: playerFor(token).characters, complete: true };
      const { characters, complete } = await real.accountCharacters(token);
      return { characters: [...characters, RECRUIT], complete };
    },

    async character(slug) {
      if (!isFictional(slug)) return real.character(slug);
      const character = known.get(slug)?.character;
      return character && character.level >= MIN_SHEET_LEVEL
        ? { ...character, lastPlayedAt: LAST_PLAYED_AT }
        : null;
    },

    async sheet(slug) {
      if (!isFictional(slug)) return real.sheet(slug);
      const { character, sheet } = known.get(slug) ?? {};
      if (sheet === 'down') throw new Error('panne simulée');
      return character && sheet === 'shown' ? sheetOf(character) : null;
    },

    async guildMembers(slug) {
      if (!isFictional(slug)) return real.guildMembers(slug);
      const members = [...known.values()]
        .map(({ character }) => character)
        .filter(({ guild }) => guild?.slug === slug)
        .map(({ guild: _, raceName: __, rulesetName: ___, ...member }) => member);
      return { members, complete: members.length > 0, asOf: LAST_PLAYED_AT };
    },

    item: async (id) => (id < 0 ? itemOf(id) : real.item(id)),
  };
}
