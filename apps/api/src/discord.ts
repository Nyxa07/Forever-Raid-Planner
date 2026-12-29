import { z } from 'zod';
import { AppError } from './errors.ts';

const API = 'https://discord.com/api/webhooks';
/** Inférieur à celui du front, pour qu'il reçoive l'erreur. */
const TIMEOUT_MS = 10_000;

/** De quoi publier dans un channel. Le jeton suffit pour le faire : il est secret. */
export interface Webhook {
  id: string;
  token: string;
}

/** Une ligne de texte, puis une carte. Du texte brut : seul ce module écrit le Markdown de Discord. */
export interface DiscordMessage {
  /** Ce qui se passe, puis à propos de quoi. */
  news: string;
  subject: string;
  title: string;
  text: string;
  link: { label: string; url: string };
}

/** Seul endroit qui connaît Discord, et n'appelle que lui. Ses erreurs ne citent jamais un jeton. */
export interface DiscordClient {
  /** Webhook dont un joueur a donné l'adresse, ou null si ce n'en est pas une ou s'il n'existe pas. */
  findWebhook: (address: string) => Promise<Webhook | null>;
  /** Publie sans jamais notifier personne ; faux si le webhook n'existe plus. */
  post: (webhook: Webhook, message: DiscordMessage) => Promise<boolean>;
}

const ADDRESS =
  /^https:\/\/(?:(?:ptb|canary)\.)?discord(?:app)?\.com\/api\/(?:v\d+\/)?webhooks\/(\d+)\/([\w-]+)\/?$/;

const plain = (text: string) => text.replace(/[\\*_~`|<>[\]]/g, '\\$&');

function toPayload({ news, subject, title, text, link }: DiscordMessage) {
  return {
    content: `${plain(news)} : **${plain(subject)}**`,
    embeds: [
      {
        title: plain(title),
        // Pas dans le champ `url` de la carte : rien ne dit que Discord y accepte une adresse locale.
        description: `${plain(text)}\n\n**[${plain(link.label)}](${link.url})**`,
      },
    ],
    allowed_mentions: { parse: [] },
  };
}

const failure = z.object({ code: z.number() });

/** Le code d'erreur de Discord, sans le reste de sa réponse, qui pourrait citer l'adresse. */
async function describe(res: Response): Promise<string> {
  const { data } = failure.safeParse(await res.json().catch(() => null));
  return `Discord : réponse ${res.status}, code ${data?.code ?? 'inconnu'}`;
}

export function createDiscordClient(doFetch: typeof fetch = fetch): DiscordClient {
  /** Vrai si Discord accepte, faux s'il ne connaît pas le webhook ; lève sinon. */
  async function request({ id, token }: Webhook, query = '', init?: RequestInit) {
    let res: Response;
    try {
      const signal = AbortSignal.timeout(TIMEOUT_MS);
      res = await doFetch(`${API}/${id}/${token}${query}`, { ...init, signal });
    } catch (cause) {
      throw unavailable(cause);
    }
    if (res.ok) return true;
    if (res.status === 401 || res.status === 404) return false;
    const cause = new Error(await describe(res));
    if (res.status === 429 || res.status >= 500) throw unavailable(cause);
    // Réessayer n'y changerait rien. Un forum, par exemple, n'accepte que des messages avec un sujet.
    throw new AppError(
      502,
      'discord_refused',
      "Discord refuse ce message : vérifie que le webhook est celui d'un channel textuel, pas d'un forum",
      { cause },
    );
  }

  return {
    async findWebhook(address) {
      const [, id, token] = ADDRESS.exec(address.trim()) ?? [];
      if (!id || !token) return null;
      return (await request({ id, token })) ? { id, token } : null;
    },
    // Sans `wait`, Discord répond avant d'avoir publié, et tairait un échec.
    post: (webhook, message) =>
      request(webhook, '?wait=true', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(toPayload(message)),
      }),
  };
}

const unavailable = (cause: unknown) =>
  new AppError(502, 'discord_unavailable', 'Discord ne répond pas, réessaie dans un instant', {
    cause,
  });
