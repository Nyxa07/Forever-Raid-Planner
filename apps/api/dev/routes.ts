import { and, gt, isNull, ne, or } from 'drizzle-orm';
import type { App } from '../src/app.ts';
import type { Db } from '../src/db/index.ts';
import { raids } from '../src/db/schema.ts';
import { GUILD, GUILDS, PLAYERS, type Player } from './players.ts';
import { shareRaidsWithRealAccounts } from './seed.ts';

const LOGIN_PATH = '/dev/login';
export const loginPage = (apiPort: number) => `http://localhost:${apiPort}${LOGIN_PATH}`;

const escapeHtml = (text: string) => text.replace(/[&<>"]/g, (char) => `&#${char.charCodeAt(0)};`);

interface DevRoutes {
  db: Db;
  webUrl: string;
  /** Adresse de la vraie connexion Battle.net, ou null sans identifiants. */
  battleNetUrl: ((state: string) => string) | null;
  now: () => Date;
}

/** Page qui s'intercale avant Battle.net, en local seulement, pour choisir qui être. */
export function devRoutes(app: App, { db, webUrl, battleNetUrl, now }: DevRoutes) {
  app.get<{ Querystring: { state?: string } }>(LOGIN_PATH, (req, reply) => {
    const state = req.query.state ?? '';
    return reply.type('text/html').send(page(state));
  });

  // Avant la réponse : la page suivante affiche déjà les raids partagés.
  app.addHook('onSend', async (req) => {
    if (req.routeOptions.url === '/auth/callback') shareRaidsWithRealAccounts(db);
  });

  function page(state: string): string {
    const battleNet = battleNetUrl
      ? `<p><a href="${escapeHtml(battleNetUrl(state))}">Mon compte Battle.net</a>
<small>avec tes personnages, plus un personnage fictif membre de la guilde</small></p>`
      : `<p><small>Pour utiliser aussi ton compte Battle.net, renseigne <code>CLIENT_ID</code> et
<code>CLIENT_SECRET</code> dans <code>.env</code>.</small></p>`;

    const link = ({ bnetId, pseudo, main, hint }: Player) => {
      const href = `/auth/callback?${new URLSearchParams({ code: bnetId, state })}`;
      const about = hint ?? [main.className, main.guild?.name].filter(Boolean).join(', ');
      return `<li><a href="${escapeHtml(href)}">${pseudo}</a> <small>${about}</small></li>`;
    };
    const suggested = PLAYERS.filter((player) => player.hint);
    const others = PLAYERS.filter((player) => !player.hint);

    const byLink = db
      .select({ id: raids.id, title: raids.title })
      .from(raids)
      .where(and(or(isNull(raids.guildId), ne(raids.guildId, GUILD.id)), gt(raids.startsAt, now())))
      .all()
      .map(({ id, title }) => `<li><a href="${webUrl}/raids/${id}">${escapeHtml(title)}</a></li>`);

    return `<!doctype html>
<html lang="fr">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>Connexion locale</title>
<style>
  :root { color-scheme: light dark; }
  body { font: 16px/1.7 system-ui; max-width: 44rem; margin: 2rem auto; padding: 0 1rem; }
  h2 { margin: 2rem 0 0; font-size: 1.1rem; }
  ul { margin: .5rem 0; padding-left: 1.2rem; }
  small { opacity: .7; }
</style>
<h1>Qui es-tu ?</h1>
<p>Cette page n'existe qu'en développement. Pour être plusieurs joueurs à la fois, ouvre une fenêtre
privée par joueur.</p>
${battleNet}
<h2>Joueurs fictifs</h2>
<ul>
${suggested.map(link).join('\n')}
</ul>
<details>
<summary>Les ${others.length} autres</summary>
<ul>
${others.map(link).join('\n')}
</ul>
</details>
<h2>Guildes fictives</h2>
<p><small>Griffes les a toutes, et en change depuis la page Guilde.</small></p>
<ul>
${GUILDS.map(({ name, hint }) => `<li>${name} <small>${hint}</small></li>`).join('\n')}
</ul>
<h2>Raids hors de la guilde</h2>
<p><small>Absents de l'accueil de ses membres. À ouvrir par ce lien une fois connecté : un raid
réservé à une autre guilde doit être refusé.</small></p>
<ul>
${byLink.join('\n')}
</ul>
<p><small>Dates dépassées ? Arrête le serveur, puis <code>npm run dev:reset</code>.</small></p>
</html>`;
  }
}
