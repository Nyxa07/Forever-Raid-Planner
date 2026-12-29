import type { GuildDetail, RaidDetail } from '@frp/shared';
import { describe, expect, it } from 'vitest';
import type { BlizzardCharacter } from '../src/blizzard/client.ts';
import { createDiscordClient } from '../src/discord.ts';
import { AppError } from '../src/errors.ts';
import {
  character,
  fakeBlizzard,
  fakeDiscord,
  type Player,
  RIVAUX,
  raidInput,
  setup,
  VEILLEURS,
  WEB,
} from './helpers.ts';

const WEBHOOK = 'https://discord.com/api/webhooks/123/jeton-secret';
const OTHER_WEBHOOK = 'https://discord.com/api/webhooks/456/autre-jeton';
const known = () => ({
  [WEBHOOK]: { id: '123', token: 'jeton-secret' },
  [OTHER_WEBHOOK]: { id: '456', token: 'autre-jeton' },
});

/** Veilleurs : le compte 1 en est GM, comme des Rivaux, et le compte 2 simple membre. */
async function setupDiscord() {
  const accounts: Record<number, BlizzardCharacter[]> = {
    1: [character(1, { guild: VEILLEURS }), character(10, { guild: RIVAUX })],
    2: [character(2, { guild: VEILLEURS })],
    3: [character(3)],
  };
  const discord = fakeDiscord(known());
  const ctx = await setup(fakeBlizzard(accounts, { 1: 0, 10: 0, 2: 5 }), discord);
  const [master, member, outsider] = [
    await ctx.login('1'),
    await ctx.login('2'),
    await ctx.login('3'),
  ];
  const link = (player: Player, url = WEBHOOK, guildId = VEILLEURS.id) =>
    player.call('PUT', `/api/guilds/${guildId}/discord`, { url });
  const unlink = (player: Player) => player.call('DELETE', `/api/guilds/${VEILLEURS.id}/discord`);
  const hasDiscord = async (player: Player) =>
    ((await player.call('GET', '/api/guilds')).json() as GuildDetail[]).find(
      ({ id }) => id === VEILLEURS.id,
    )?.hasDiscord;
  return { ...ctx, accounts, discord, master, member, outsider, link, unlink, hasDiscord };
}

/** La même guilde, reliée, avec un raid géré par son GM. */
async function setupLinkedRaid(over: Parameters<typeof raidInput>[0] = {}) {
  const ctx = await setupDiscord();
  const { master, link } = ctx;
  await link(master);
  const input = raidInput({ guildId: VEILLEURS.id, ...over });
  const { id }: RaidDetail = (await master.call('POST', '/api/raids', input)).json();
  const url = `/api/raids/${id}`;
  const read = async (player: Player): Promise<RaidDetail> =>
    (await player.call('GET', url)).json();
  const announce = (player: Player, postedAt: string | null = null) =>
    player.call('POST', `${url}/discord`, { postedAt });
  return { ...ctx, id, url, read, announce };
}

describe('relier une guilde à Discord', () => {
  it('revient à ceux qui la configurent', async () => {
    const { hasDiscord, link, master, member, outsider, unlink } = await setupDiscord();
    expect((await link(member)).statusCode).toBe(403);
    expect((await link(outsider)).statusCode).toBe(404);
    expect(await hasDiscord(master)).toBe(false);

    expect((await link(master)).statusCode).toBe(204);
    expect(await hasDiscord(member)).toBe(true);
    expect((await unlink(member)).statusCode).toBe(403);
    expect((await unlink(master)).statusCode).toBe(204);
    expect(await hasDiscord(master)).toBe(false);
  });

  it("refuse un webhook que Discord ne connaît pas, et garde l'ancien", async () => {
    const { hasDiscord, link, master } = await setupDiscord();
    await link(master);
    for (const url of ['https://discord.com/api/webhooks/9/inconnu', 'https://exemple.fr', '']) {
      const res = await link(master, url);
      expect(res.statusCode).toBe(400);
      expect(res.json().code).toBe('unknown_webhook');
    }
    expect(await hasDiscord(master)).toBe(true);
  });

  it("ne rend jamais l'adresse du webhook", async () => {
    const { link, master, read, url } = await setupLinkedRaid();
    const bodies = [
      (await link(master)).body,
      (await master.call('GET', '/api/guilds')).body,
      (await master.call('GET', url)).body,
    ];
    expect((await read(master)).discord).toEqual({ postedAt: null });
    for (const body of bodies) expect(body).not.toContain('jeton-secret');
  });
});

describe('annoncer un raid', () => {
  it('publie la date, les places et le lien, puis rappelle avec les inscrits', async () => {
    const { announce, clock, discord, id, master, member, read, url } = await setupLinkedRaid();
    const announced = await announce(master);
    expect(announced.statusCode).toBe(200);
    const postedAt = clock.now.toISOString();
    expect(announced.json().discord).toEqual({ postedAt });
    expect(discord.posts).toEqual([
      {
        id: '123',
        message: {
          news: 'Inscriptions ouvertes',
          subject: 'Hyjal du mercredi',
          title: "Sommet d'Hyjal · mercredi 13 janvier à 20:30 (heure de Paris)",
          text: '20 places',
          link: { label: "Voir le raid et s'inscrire", url: `${WEB}/raids/${id}` },
        },
      },
    ]);

    await member.call('PUT', `${url}/signup`, {
      characterId: 2,
      spec: 'warrior-protection',
      attendance: 'present',
    });
    clock.now = new Date('2027-01-11T12:00:00Z');
    expect((await announce(master, postedAt)).statusCode).toBe(200);
    expect(discord.posts.at(-1)?.message).toMatchObject({
      news: 'Rappel, inscriptions toujours ouvertes',
      text: '1 présent sur 20 · Tank : 1 · Soin : 0 · DPS mêlée : 0 · DPS distance : 0',
    });
    expect((await read(master)).discord).toEqual({ postedAt: '2027-01-11T12:00:00.000Z' });
  });

  it("n'envoie qu'un message quand deux gestionnaires le demandent", async () => {
    const { announce, clock, discord, master } = await setupLinkedRaid();
    const together = await Promise.all([announce(master), announce(master)]);
    expect(together.map((res) => res.statusCode).sort()).toEqual([200, 409]);
    const stale = await announce(master);
    expect(stale.json().code).toBe('stale_discord');
    expect(discord.posts).toHaveLength(1);
    expect((await announce(master, clock.now.toISOString())).statusCode).toBe(200);
  });

  it('est réservé à ses gestionnaires, seuls à voir la date du dernier message', async () => {
    const { announce, discord, member, outsider, read } = await setupLinkedRaid();
    expect((await announce(member)).statusCode).toBe(403);
    expect((await announce(outsider)).statusCode).toBe(403);
    expect((await read(member)).discord).toBeNull();
    expect(discord.posts).toEqual([]);
  });

  it('demande des inscriptions ouvertes', async () => {
    const { announce, clock, discord, master, url } = await setupLinkedRaid();
    for (const status of ['closed', 'cancelled']) {
      await master.call('PATCH', url, { status });
      expect((await announce(master)).json().code).toBe('signups_closed');
    }
    await master.call('PATCH', url, { status: 'open' });
    clock.now = new Date('2027-01-13T19:30:00Z');
    expect((await announce(master)).json().code).toBe('signups_closed');
    expect(discord.posts).toEqual([]);
  });

  it('demande une guilde reliée', async () => {
    const { announce, master, read, unlink } = await setupLinkedRaid();
    await unlink(master);
    expect((await read(master)).discord).toBeNull();
    expect((await announce(master)).json().code).toBe('no_webhook');

    const open = await setupLinkedRaid({ guildId: null });
    expect((await open.read(open.master)).discord).toBeNull();
    expect((await open.announce(open.master)).json().code).toBe('no_webhook');
  });

  it('reste à faire si le webhook a disparu ou si Discord est en panne', async () => {
    const { announce, discord, link, master, read } = await setupLinkedRaid();
    for (const address of Object.keys(discord.known)) delete discord.known[address];
    const gone = await announce(master);
    expect(gone.statusCode).toBe(409);
    expect(gone.json().message).toContain("n'existe plus");
    expect((await read(master)).discord).toEqual({ postedAt: null });

    Object.assign(discord.known, known());
    const { post } = discord;
    discord.post = async () => {
      throw new AppError(502, 'discord_unavailable', 'Panne');
    };
    await link(master);
    expect((await announce(master)).statusCode).toBe(502);
    expect((await read(master)).discord).toEqual({ postedAt: null });
    discord.post = post;
    expect((await announce(master)).statusCode).toBe(200);
  });

  it('ne montre pas comme publié un message en cours, qui peut encore échouer', async () => {
    const { announce, discord, master, read } = await setupLinkedRaid();
    const { post } = discord;
    let fail = () => {};
    const started = new Promise<void>((resolve) => {
      discord.post = () => {
        resolve();
        return new Promise((_, reject) => {
          fail = () => reject(new AppError(502, 'discord_unavailable', 'Panne'));
        });
      };
    });
    const slow = announce(master);
    await started;
    expect((await read(master)).discord).toEqual({ postedAt: null });
    expect((await announce(master)).json().code).toBe('stale_discord');
    fail();
    expect((await slow).statusCode).toBe(502);
    discord.post = post;
    expect((await announce(master)).statusCode).toBe(200);
  });

  it('est à refaire sur un autre channel, de la même guilde ou d’une autre', async () => {
    const { announce, discord, link, master, read, url } = await setupLinkedRaid();
    await announce(master);
    await link(master);
    expect((await read(master)).discord?.postedAt).not.toBeNull();

    await link(master, OTHER_WEBHOOK);
    expect((await read(master)).discord).toEqual({ postedAt: null });
    await announce(master);
    await link(master, WEBHOOK, RIVAUX.id);
    await master.call('PATCH', url, { guildId: RIVAUX.id });
    expect((await read(master)).discord).toEqual({ postedAt: null });
    await announce(master);
    expect(discord.posts.map(({ id, message }) => [id, message.news])).toEqual([
      ['123', 'Inscriptions ouvertes'],
      ['456', 'Inscriptions ouvertes'],
      ['123', 'Inscriptions ouvertes'],
    ]);
  });

  it("n'est plus permis à un gestionnaire sorti de la guilde", async () => {
    const { accounts, announce, discord, login } = await setupLinkedRaid();
    accounts[1] = [character(1, { guild: null })];
    const former = await login('1');
    const refused = await announce(former);
    expect(refused.statusCode).toBe(403);
    expect(refused.json().message).toContain('membre de la guilde');
    expect(discord.posts).toEqual([]);
  });
});

describe('client Discord', () => {
  const webhook = { id: '123', token: 'jeton-secret' };
  const message = {
    news: 'Inscriptions ouvertes',
    subject: '*Hyjal* [ici](https://x.fr) <@1> @everyone',
    title: 'Titre',
    text: 'Texte',
    link: { label: 'Voir', url: 'http://localhost:8100/raids/a_b' },
  };
  const answering = (status: number, body: unknown = null) =>
    createDiscordClient(async () => Response.json(body, { status }));

  it('trouve un webhook par son adresse, sans jamais appeler que Discord', async () => {
    const called: string[] = [];
    const client = createDiscordClient(async (input) => {
      called.push(String(input));
      return Response.json({});
    });
    for (const address of [
      WEBHOOK,
      ` ${WEBHOOK}/ `,
      'https://discordapp.com/api/webhooks/123/jeton-secret',
      'https://canary.discord.com/api/v10/webhooks/123/jeton-secret',
    ]) {
      expect(await client.findWebhook(address)).toEqual(webhook);
    }
    expect(new Set(called)).toEqual(new Set([WEBHOOK]));

    called.length = 0;
    for (const address of [
      'http://discord.com/api/webhooks/123/jeton',
      'https://discord.com.exemple.fr/api/webhooks/123/jeton',
      'https://exemple.fr/https://discord.com/api/webhooks/123/jeton',
      'https://discord.com/api/webhooks/123',
      'https://discord.com/api/webhooks/123/../../users/@me',
      'https://discord.com/channels/1/2',
    ]) {
      expect(await client.findWebhook(address)).toBeNull();
    }
    expect(called).toEqual([]);
  });

  it('publie une carte qui ne notifie personne, et les textes tels quels', async () => {
    const calls: { url: string; body: unknown }[] = [];
    const client = createDiscordClient(async (input, init) => {
      calls.push({ url: String(input), body: JSON.parse(String(init?.body)) });
      return Response.json({});
    });
    expect(await client.post(webhook, message)).toBe(true);
    expect(calls).toEqual([
      {
        url: `${WEBHOOK}?wait=true`,
        body: {
          content:
            'Inscriptions ouvertes : **\\*Hyjal\\* \\[ici\\](https://x.fr) \\<@1\\> @everyone**',
          embeds: [
            {
              title: 'Titre',
              description: 'Texte\n\n**[Voir](http://localhost:8100/raids/a_b)**',
            },
          ],
          allowed_mentions: { parse: [] },
        },
      },
    ]);
  });

  it('distingue un webhook disparu, une panne et un refus définitif', async () => {
    for (const status of [401, 404]) {
      expect(await answering(status).findWebhook(WEBHOOK)).toBeNull();
      expect(await answering(status).post(webhook, message)).toBe(false);
    }
    const offline = createDiscordClient(async () => {
      throw new TypeError('fetch failed');
    });
    for (const client of [answering(429), answering(500), offline]) {
      await expect(client.post(webhook, message)).rejects.toMatchObject({
        status: 502,
        code: 'discord_unavailable',
      });
    }
    await expect(answering(400).post(webhook, message)).rejects.toMatchObject({
      status: 502,
      code: 'discord_refused',
    });
  });

  it("ne garde d'une erreur que son code, sans risquer de citer le jeton", async () => {
    const body = { code: 220001, message: `Refusé : ${WEBHOOK}` };
    const err = await answering(400, body)
      .post(webhook, message)
      .catch((err: Error) => err);
    expect(String((err as Error).cause)).toBe('Error: Discord : réponse 400, code 220001');
  });
});
