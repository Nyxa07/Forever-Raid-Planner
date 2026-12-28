import type { BlizzardClient } from '../src/blizzard/client.ts';
import { equipmentOf, FICTIONAL, PLAYERS, RECRUIT } from './players.ts';

const isFictional = (value: string) => value.startsWith(FICTIONAL);

const players = new Map(PLAYERS.map((player) => [player.bnetId, player]));
const sheets = new Map(
  [...PLAYERS, { characters: [RECRUIT], equipment: 'shown' }].flatMap(({ characters, equipment }) =>
    characters.map((character) => [character.slug, { character, equipment }]),
  ),
);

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
      return sheets.get(slug)?.character ?? null;
    },

    async equipment(slug) {
      if (!isFictional(slug)) return real.equipment(slug);
      const sheet = sheets.get(slug);
      if (sheet?.equipment === 'down') throw new Error('panne simulée');
      return sheet?.equipment === 'shown' ? equipmentOf(sheet.character) : null;
    },
  };
}
