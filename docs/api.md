# Contrat de l'API

Les formes de données sont dans `packages/shared` ; ce document fixe les routes et les règles.
Toutes les routes `/api` exigent une session, sauf `auth/login` et `auth/logout`. Une erreur a la
forme `{ code, message }`, où `message` est en français et affichable tel quel.

## Routes

| Route                                            | Accès                      | Corps → réponse                              |
| ------------------------------------------------ | -------------------------- | -------------------------------------------- |
| `GET /api/auth/login?returnTo=`                  | libre                      | redirection vers Battle.net, puis `returnTo` |
| `POST /api/auth/logout`                          | libre                      | → 204                                        |
| `GET /api/me`                                    | connecté                   | → `Me`                                       |
| `GET /api/characters`                            | connecté                   | → `Character[]`, les siens                   |
| `GET /api/raids`                                 | connecté                   | → `RaidSummary[]`                            |
| `POST /api/raids`                                | connecté                   | `RaidInput` → 201 `RaidDetail`               |
| `GET /api/raids/:id`                             | connecté                   | → `RaidDetail`                               |
| `PATCH /api/raids/:id`                           | gestionnaire               | `RaidPatch` → `RaidDetail`                   |
| `PUT /api/raids/:id/signup`                      | connecté                   | `SignupInput` → `RaidDetail`                 |
| `DELETE /api/raids/:id/signup`                   | connecté                   | → `RaidDetail`, ou 204 si l'accès est perdu  |
| `PUT /api/raids/:id/roster`                      | gestionnaire               | `RosterInput` → `RaidDetail`                 |
| `PUT /api/raids/:id/publication`                 | gestionnaire               | `{ published }` → `RaidDetail`               |
| `PUT /api/raids/:id/managers/:userId`            | propriétaire               | → `RaidDetail`                               |
| `DELETE /api/raids/:id/managers/:userId`         | propriétaire, ou soi-même  | → `RaidDetail`, ou 204 si l'accès est perdu  |
| `GET /api/raids/:id/signups/:signupId/equipment` | gestionnaire, ou l'inscrit | → `Equipment`                                |

## Règles

**Accès.** `guildId` réserve un raid à une guilde ; null l'ouvre à toute personne connectée qui a le
lien, dont l'identifiant est aléatoire (au moins 96 bits). Un raid réservé donne 403 `guild_only` à
qui n'a aucun personnage dans la guilde, sauf à ses gestionnaires et à ses inscrits. On ne le réserve
qu'à une guilde dont on fait partie (400 `unknown_guild`). Un raid inconnu donne 404 `not_found`.

**Liste.** `GET /api/raids` renvoie les raids gérés ou rejoints, à venir ou passés depuis moins de 30
jours, et les raids réservés aux guildes de l'utilisateur, à venir ou de la semaine en cours, qui va
du mercredi au mardi en heure de Paris ; du plus proche au plus lointain, puis les passés du plus
récent au plus ancien.

**Guildes.** Lues sur la fiche de chaque personnage à la connexion, puis une fois par jour. Un
personnage de niveau inférieur à 10 n'a pas de fiche, donc pas de guilde connue. Une fiche illisible
ou introuvable laisse la dernière guilde connue.

**Gestionnaires.** Le créateur est propriétaire et gestionnaire. Il peut nommer d'autres
gestionnaires parmi les inscrits (400 `not_signed_up` sinon). Il ne peut pas être retiré
(400 `owner_required`). Une action interdite donne 403 `forbidden`.

**Dates.** Créer un raid dans le passé, ou le déplacer dans le passé, donne 400 `past_date`.

**Inscriptions.** Elles sont ouvertes si le statut est `open` et que le raid n'a pas commencé ; sinon
s'inscrire, modifier ou se retirer donne 409 `signups_closed`. Une inscription par joueur et par
raid ; `PUT` la crée ou la remplace. Le personnage doit appartenir au joueur (400
`unknown_character`). Les inscrits, leurs rôles et commentaires sont visibles par tous ceux qui
voient le raid. `character` vaut null si ses données Blizzard ont été purgées.

**Groupes.** Un raid a `raidSize` places et, dès sa création, un groupe par tranche de 5, comme en jeu.
Changer `raidSize` ajoute ou retire les derniers groupes, dont les joueurs redeviennent à placer. Un
groupe peut dépasser 5 joueurs, le front le signale. Un inscrit est dans un groupe, remplaçant
(`bench`), ou à placer s'il ne figure nulle part. Un inscrit absent ne se place pas. `PUT roster`
remplace toute la répartition : un identifiant inconnu, en double ou absent, ou un autre nombre de
groupes, donne 400 `invalid_roster`. L'ordre est conservé.

**Concurrence.** Chaque changement de la répartition incrémente `version`, y compris quand un joueur
placé se retire ou passe absent, ce qui libère sa place. Une version périmée donne 409
`stale_roster`.

**Publication.** Avant, `roster` vaut null pour un simple joueur. Après, les changements sont visibles
immédiatement. Un gestionnaire voit toujours `roster`.

**Équipement.** Moyenne des niveaux connus, hors chemise, tabard et munitions (`SHIRT`, `TABARD`,
`AMMO`) ; `countedItems` compte les pièces hors ces trois emplacements. Gardé 15 minutes en mémoire.
Introuvable : 404 `equipment_unavailable`. Blizzard en panne : 502 `blizzard_unavailable`.
