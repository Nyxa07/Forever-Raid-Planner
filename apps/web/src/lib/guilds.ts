import type {
  Guild,
  GuildDetail,
  GuildMember,
  GuildSettings,
  OwnCharacter,
  OwnGuild,
} from '@frp/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './api.ts';

export const guildsQuery = queryOptions({
  queryKey: ['guilds'],
  queryFn: () => api<GuildDetail[]>('/guilds'),
  // Lire une guilde pour la première fois prend une minute ou deux : suivre l'arrivée des fiches.
  refetchInterval: ({ state }) => (state.data?.some((guild) => guild.syncing) ? 5_000 : false),
});

const LAST_GUILD = 'lastGuild';

/** Retient sur cet appareil la guilde consultée, pour la rouvrir la prochaine fois. */
export const rememberGuild = ({ id }: Guild) => localStorage.setItem(LAST_GUILD, String(id));

/** Guilde à ouvrir quand l'adresse n'en nomme aucune : la dernière consultée ou, à défaut, la première. */
export function guildToOpen<G extends Guild>(guilds: G[]): G | undefined {
  const last = localStorage.getItem(LAST_GUILD);
  return guilds.find(({ id }) => String(id) === last) ?? guilds[0];
}

/** Change une guilde, puis relit tout ce qui dépend de ses réglages. */
function useGuildMutation<Result, Variables = void>(
  mutationFn: (variables: Variables) => Promise<Result>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () =>
      Promise.all(
        // Même hors de l'écran : le formulaire d'un raid prend ses choix dans le cache, à l'ouverture.
        ['guilds', 'characters', 'raid'].map((key) =>
          queryClient.invalidateQueries({ queryKey: [key], refetchType: 'all' }),
        ),
      ),
  });
}

export const useSaveSettings = (guildId: number) =>
  useGuildMutation((settings: GuildSettings) =>
    api<GuildSettings>(`/guilds/${guildId}/settings`, 'PUT', settings),
  );

export const useLinkDiscord = (guildId: number) =>
  useGuildMutation((url: string) => api<void>(`/guilds/${guildId}/discord`, 'PUT', { url }));

export const useUnlinkDiscord = (guildId: number) =>
  useGuildMutation(() => api<void>(`/guilds/${guildId}/discord`, 'DELETE'));

/** Guildes des personnages, sans doublon et dans leur ordre : celle du plus haut niveau d'abord. */
function guildsOf(characters: OwnCharacter[]): OwnGuild[] {
  const byId = new Map(characters.flatMap(({ guild }) => (guild ? [[guild.id, guild]] : [])));
  return [...byId.values()];
}

/**
 * Guildes proposées pour un raid, et celles que le rang de l'utilisateur lui refuse. `current`, celle du
 * raid qu'il modifie, reste proposée : il a pu perdre son rang, ou ne jamais en avoir fait partie.
 */
export function raidGuildsOf(characters: OwnCharacter[], current?: Guild) {
  const mine = guildsOf(characters);
  const isOffered = (guild: OwnGuild) => guild.canCreateRaids || guild.id === current?.id;
  const offered: Guild[] = mine.filter(isOffered);
  if (current && !offered.some(({ id }) => id === current.id)) offered.unshift(current);
  return { offered, refused: mine.filter((guild) => !isOffered(guild)) };
}

export const rankName = (rank: number) => (rank === 0 ? 'GM' : `Rang ${rank}`);

/** Membres de chaque rang porté dans la guilde, du GM au dernier. */
export function ranksOf(members: GuildMember[]) {
  const byRank = Map.groupBy(
    members.filter((member) => member.rank !== null),
    ({ rank }) => rank as number,
  );
  return [...byRank].map(([rank, holders]) => ({ rank, holders })).sort((a, b) => a.rank - b.rank);
}

/**
 * Choix d'un « jusqu'au rang » : le GM seul, puis chaque rang porté, et celui déjà choisi même si plus
 * personne ne le porte. Rien au-dessus de `from`.
 */
export function rankChoices(members: GuildMember[], chosen: number | null, from = 0) {
  const ranks = new Set([
    0,
    ...ranksOf(members).map(({ rank }) => rank),
    ...(chosen ? [chosen] : []),
  ]);
  return [...ranks]
    .filter((rank) => rank >= from)
    .sort((a, b) => a - b)
    .map((rank) => ({ rank, label: rank === 0 ? 'Le GM seulement' : `Du GM au rang ${rank}` }));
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
