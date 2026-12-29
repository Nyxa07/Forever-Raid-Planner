# Forever Raid Planner

Petite app web pour organiser des raids sur World of Warcraft Forever : on crée un raid, on partage
le lien ou on le réserve à sa guilde, les joueurs s'inscrivent avec un personnage de leur compte
Battle.net, puis le gestionnaire répartit les inscrits en groupes, à la main ou à partir d'une
proposition. Chaque guilde choisit les rangs qui peuvent y créer des raids.

## Démarrer

Prérequis : Node 24.

1. `npm install`
2. `npm run dev`, puis ouvrir http://localhost:8100.

Rien d'autre à configurer : l'app s'ouvre avec des guildes fictives, leurs joueurs et leurs raids. En
local, « Se connecter » demande quel joueur être, et dit ce que chacun permet d'essayer ; une fenêtre
privée par joueur permet d'en être plusieurs à la fois.

### Avec son compte Battle.net

1. Créer un client sur le [portail développeur Battle.net](https://community.developer.battle.net/access/clients),
   avec `http://localhost:4100/auth/callback` comme Redirect URL.
2. Copier `.env.example` vers `.env`, y renseigner `CLIENT_ID` et `CLIENT_SECRET`, puis relancer.

La page de connexion propose alors aussi ce compte. Il garde ses vrais personnages, reçoit en plus un
personnage de la guilde fictive, et gère une partie de ses raids.

### Avec Discord

Sur un serveur Discord à soi, créer un webhook (paramètres du serveur, Intégrations), puis coller son
adresse dans les réglages de la guilde, connecté en Brisefer. Les raids qu'il gère proposent alors « Annoncer
sur Discord ». Les messages partent vraiment, mais leur lien ne s'ouvre que sur cette machine.

### Données locales

Elles sont dans `data/dev`, créées au premier lancement puis conservées. Pour repartir de données
neuves, avec des raids à venir et passés : arrêter l'app, puis `npm run dev:reset`.

L'API est sur http://localhost:4100. Si un port est pris, changer `WEB_PORT` ou `API_PORT` dans `.env`
(changer `API_PORT` impose de mettre à jour la Redirect URL).

## Commandes

| Commande              | Effet                                                                 |
| --------------------- | --------------------------------------------------------------------- |
| `npm run dev`         | API et front, avec rechargement et joueurs fictifs                    |
| `npm run dev:reset`   | Données locales remises à neuf                                        |
| `npm run check`       | Lint, types et tests                                                  |
| `npm run format`      | Mise en forme                                                         |
| `npm run db:generate` | Nouvelle migration après un changement de `apps/api/src/db/schema.ts` |

## Héberger

Docker lance l'API et Caddy, qui sert le front et gère le certificat HTTPS. Il faut un domaine qui
pointe vers le serveur et les ports 80 et 443 ouverts.

1. Déclarer aussi `https://<domaine>/auth/callback` comme Redirect URL sur le portail Battle.net.
2. Sur le serveur, cloner le dépôt et créer `.env` avec `CLIENT_ID`, `CLIENT_SECRET` et
   `PUBLIC_URL=https://<domaine>`, sans barre finale.
3. `docker compose up -d --build`, puis `git pull` et la même commande à chaque mise à jour.

La base est copiée chaque jour, et avant chaque migration, à côté d'elle ; les copies sont gardées sept
jours. Cela protège d'une erreur, pas de la perte du serveur. Pour en récupérer une copie :
`docker compose cp api:/app/data/backups ./sauvegardes`. Ces copies contiennent des données Blizzard
et ne doivent pas être gardées plus de sept jours.

## Structure

- `packages/shared` : contrat entre l'API et le front (schémas Zod), données de jeu, fuseau horaire.
- `apps/api` : Fastify et SQLite. `src/blizzard` est le seul endroit qui connaît l'API Blizzard.
  `dev` contient les joueurs fictifs et la connexion sans mot de passe : l'image Docker ne l'inclut pas.
- `apps/web` : React, Vite et Tailwind.

## Données Blizzard

L'API de WoW Forever n'est pas documentée par Blizzard et peut changer. Le token Battle.net d'un
joueur n'est jamais conservé. Ses personnages et son BattleTag sont rafraîchis, ou effacés avant
30 jours, comme l'exigent les conditions d'utilisation de l'API.

L'app garde aussi les personnages de toute la guilde de ses utilisateurs, avec leur rang, leur équipement,
leurs spécialisations, leurs métiers et leurs statistiques : seuls les membres de cette guilde les voient.
Ils sont relus chaque jour, et effacés à la lecture qui suit leur départ, ou quand plus aucun utilisateur
n'est de la guilde.

Blizzard ne publie pas le niveau de tous les objets : les autres viennent de
[WoWSims](https://github.com/wowsims/forever), simulateur libre sous licence MIT, lu une fois par jour.

## Discord

Ceux qui configurent une guilde peuvent la relier à un channel Discord, avec un webhook : il n'y a ni bot à
inviter, ni variable à renseigner. Les gestionnaires d'un raid de la guilde peuvent alors l'y annoncer, puis
relancer les joueurs. L'app ne lit rien sur Discord et ne notifie personne.

L'adresse du webhook, qui suffit pour publier dans le channel, est gardée dans la base et donc dans ses
copies. En cas de fuite, supprimer le webhook sur Discord.

## Historique des raids

Chaque instance garde dans sa base les inscrits et les groupes de chaque raid, tels qu'à son heure, sans
limite de durée, et les changements de réponse des joueurs pendant deux ans. Le lien vers un personnage
disparaît avec ses données Blizzard.

L'app en tire deux bilans des huit dernières semaines : l'activité de la guilde, que voient tous ses
membres et qui ne montre rien de négatif sur un joueur, et celle de chaque joueur, désistements compris,
qu'il est seul à voir. Le noyau régulier d'une guilde peut remonter plus loin : il se cherche dans ses quatre
dernières semaines de raids.

## Licence

[MIT](LICENSE). Elle ne couvre que le code : les données et les images du jeu appartiennent à Blizzard.

Projet de fans, non affilié à Blizzard Entertainment.
