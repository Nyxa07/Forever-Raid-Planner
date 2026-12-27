# Forever Raid Planner

Petite app web pour organiser des raids sur World of Warcraft Forever : on crée un raid, on partage
le lien, les joueurs s'inscrivent avec un personnage de leur compte Battle.net, puis le gestionnaire
répartit les inscrits en groupes.

## Démarrer

Prérequis : Node 24.

1. Créer un client sur le [portail développeur Battle.net](https://community.developer.battle.net/access/clients),
   avec `http://localhost:4100/auth/callback` comme Redirect URL.
2. Copier `.env.example` vers `.env` et y renseigner `CLIENT_ID` et `CLIENT_SECRET`.
3. `npm install`, puis `npm run dev`.

L'app est sur http://localhost:8100 et l'API sur http://localhost:4100. Si un port est pris, changer
`WEB_PORT` ou `API_PORT` dans `.env` (changer `API_PORT` impose de mettre à jour la Redirect URL).

## Commandes

| Commande              | Effet                                                                      |
| --------------------- | -------------------------------------------------------------------------- |
| `npm run dev`         | API et front, avec rechargement                                            |
| `npm run demo`        | App d'essai sur http://demo.localhost:8110, sans Battle.net ni base réelle |
| `npm run check`       | Lint, types et tests                                                       |
| `npm run format`      | Mise en forme                                                              |
| `npm run db:generate` | Nouvelle migration après un changement de `apps/api/src/db/schema.ts`      |

## Structure

- `packages/shared` : contrat entre l'API et le front (schémas Zod), données de jeu, fuseau horaire.
- `apps/api` : Fastify et SQLite. `src/blizzard` est le seul endroit qui connaît l'API Blizzard.
- `apps/web` : React, Vite et Tailwind.

## Données Blizzard

L'API de WoW Forever n'est pas documentée par Blizzard et peut changer. Le token Battle.net d'un
joueur n'est jamais conservé. Ses personnages et son BattleTag sont rafraîchis, ou effacés avant
30 jours, comme l'exigent les conditions d'utilisation de l'API.

Projet de fans, non affilié à Blizzard Entertainment.
