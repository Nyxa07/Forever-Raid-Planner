# Contrat de l'API

Les formes de données sont dans `packages/shared` ; ce document fixe les routes et les règles.
Toutes les routes `/api` exigent une session, sauf `auth/login` et `auth/logout`. Une erreur a la
forme `{ code, message }`, où `message` est en français et affichable tel quel.

## Routes

| Route                                    | Accès                     | Corps → réponse                              |
| ---------------------------------------- | ------------------------- | -------------------------------------------- |
| `GET /api/auth/login?returnTo=`          | libre                     | redirection vers Battle.net, puis `returnTo` |
| `POST /api/auth/logout`                  | libre                     | → 204                                        |
| `GET /api/me`                            | connecté                  | → `Me`                                       |
| `GET /api/me/activity`                   | connecté                  | → `PlayerActivity`, la sienne                |
| `GET /api/characters`                    | connecté                  | → `OwnCharacter[]`, les siens                |
| `GET /api/characters/:id/sheet`          | voir « Fiches »           | → `CharacterSheet`                           |
| `GET /api/guilds`                        | connecté                  | → `GuildDetail[]`, les siennes               |
| `PUT /api/guilds/:id/settings`           | voir « Droits de guilde » | `GuildSettings` → `GuildSettings`            |
| `PUT /api/guilds/:id/discord`            | voir « Discord »          | `{ url }` → 204                              |
| `DELETE /api/guilds/:id/discord`         | voir « Discord »          | → 204                                        |
| `GET /api/guilds/:id/activity`           | membre de la guilde       | → `GuildActivity`                            |
| `GET /api/raids`                         | connecté                  | → `RaidSummary[]`                            |
| `POST /api/raids`                        | connecté                  | `RaidInput` → 201 `RaidDetail`               |
| `GET /api/raids/:id`                     | connecté                  | → `RaidDetail`                               |
| `PATCH /api/raids/:id`                   | gestionnaire              | `RaidPatch` → `RaidDetail`                   |
| `PUT /api/raids/:id/signup`              | connecté                  | `SignupInput` → `RaidDetail`                 |
| `DELETE /api/raids/:id/signup`           | connecté                  | → `RaidDetail`, ou 204 si l'accès est perdu  |
| `PUT /api/raids/:id/roster`              | gestionnaire              | `RosterInput` → `RaidDetail`                 |
| `GET /api/raids/:id/roster/proposal`     | gestionnaire              | → `RosterProposal`, sans rien enregistrer    |
| `PUT /api/raids/:id/publication`         | gestionnaire              | `{ published }` → `RaidDetail`               |
| `POST /api/raids/:id/discord`            | gestionnaire              | `{ postedAt }` → `RaidDetail`                |
| `PUT /api/raids/:id/owner`               | voir « Droits de guilde » | → `RaidDetail`, dont on devient propriétaire |
| `PUT /api/raids/:id/managers/:userId`    | propriétaire              | → `RaidDetail`                               |
| `DELETE /api/raids/:id/managers/:userId` | propriétaire, ou soi-même | → `RaidDetail`, ou 204 si l'accès est perdu  |

## Règles

**Accès.** `guildId` réserve un raid à une guilde ; null l'ouvre à toute personne connectée qui a le
lien, dont l'identifiant est aléatoire (au moins 96 bits). Un raid réservé donne 403 `guild_only` à
qui n'a aucun personnage dans la guilde, sauf à ses gestionnaires et à ses inscrits. On ne le réserve
qu'à une guilde dont on fait partie (400 `unknown_guild`), et où l'on a le droit de créer un raid (403
`forbidden`). Tout le monde peut créer un raid ouvert. Seul le propriétaire change `guildId` (403
`forbidden`) : un gestionnaire pourrait sinon amener le raid dans sa guilde, puis le reprendre. Un raid inconnu donne 404 `not_found`.

**Liste.** `GET /api/raids` renvoie les raids gérés ou rejoints, à venir ou passés depuis moins de 30
jours, et les raids réservés aux guildes de l'utilisateur, à venir ou de la semaine en cours, qui va
du mercredi au mardi en heure de Paris ; du plus proche au plus lointain, puis les passés du plus
récent au plus ancien.

**Guildes.** Lues sur la fiche de chaque personnage à la connexion, puis une fois par jour. Dès qu'un
utilisateur est dans une guilde, tous ses membres sont suivis, qu'ils utilisent l'app (`usesApp`) ou
non : la liste est lue à chaque connexion, leurs fiches en arrière-plan à la première, puis le tout une
fois par jour. Un personnage absent de cette liste n'est plus de la guilde. Quand la liste et la fiche d'un personnage se
contredisent, la plus récente l'emporte : une fiche date de la dernière partie du joueur. Une panne
laisse la dernière guilde connue. `syncing` signale une lecture en cours ; interrompue, elle reprend au
démarrage ou à la prochaine connexion d'un membre. `GET /api/guilds` lit la base, sans jamais
interroger Blizzard.

**Droits de guilde.** Chaque guilde a deux réglages, de la forme « du GM jusqu'à ce rang » : `raidRank`,
qui peut créer un raid réservé à la guilde (null : tous ses membres), et `settingsRank`, qui peut changer
ces réglages et reprendre un raid. Par défaut, le GM et le rang 1. Blizzard donne le numéro des rangs, de
0 pour le GM à 9, jamais leur nom. Le rang d'un joueur est celui de son personnage le mieux placé dans la
guilde ; il ne compte pas dans une autre. Il n'est que dans la liste des membres, relue à chaque connexion
et une fois par jour : une promotion se voit en se reconnectant. Un rang inconnu ne donne que les droits de
tous les membres. Personne ne peut se retirer `settingsRank` (400 `own_rank`) : le GM le garde toujours.
Les réglages d'une guilde inconnue, ou dont on ne fait pas partie, donnent 404 `not_found`.

Le droit de créer se vérifie quand on réserve le raid, jamais ensuite : qui perd son rang, ou quitte la
guilde, garde ses raids. Ceux qui peuvent configurer la guilde peuvent en devenir propriétaires
(`canTakeOver`, `PUT owner`) ; l'ancien propriétaire en reste gestionnaire, et peut être retiré.

**Gestionnaires.** Le créateur est propriétaire et gestionnaire. Il peut nommer d'autres
gestionnaires parmi les inscrits (400 `not_signed_up` sinon), quel que soit leur rang : ils gèrent ce raid,
sans aucun droit sur la guilde. Il ne peut pas être retiré
(400 `owner_required`). Une action interdite donne 403 `forbidden`.

**Dates.** Créer un raid dans le passé, ou le déplacer dans le passé, donne 400 `past_date`.

**Inscriptions.** Elles sont ouvertes si le statut est `open` et que le raid n'a pas commencé ; sinon
s'inscrire, modifier ou se retirer donne 409 `signups_closed`. Une inscription par joueur et par
raid ; `PUT` la crée ou la remplace. Le personnage doit appartenir au joueur (400
`unknown_character`), et la spécialisation (`spec`) à la classe du personnage (400 `invalid_spec`).
C'est elle qui donne le rôle : tank, soin, DPS mêlée ou DPS distance (`SPECS`, dans `packages/shared`).
Les inscrits, leurs spécialisations et commentaires sont visibles par tous ceux qui voient le raid.
`character` vaut null si ses données Blizzard ont été purgées.

**Groupes.** Un raid a `raidSize` places et, dès sa création, un groupe par tranche de 5, comme en jeu.
Changer `raidSize` ajoute ou retire les derniers groupes, dont les joueurs redeviennent à placer. Un
groupe peut dépasser 5 joueurs, le front le signale. Un inscrit est dans un groupe, remplaçant
(`bench`), ou à placer s'il ne figure nulle part. Un inscrit absent ne se place pas. `PUT roster`
remplace toute la répartition : un identifiant inconnu, en double ou absent, ou un autre nombre de
groupes, donne 400 `invalid_roster`. L'ordre est conservé.

**Concurrence.** Chaque changement de la répartition incrémente `version`, y compris quand un joueur
placé se retire ou passe absent, ce qui libère sa place. Une version périmée donne 409
`stale_roster`.

**Proposition.** `GET roster/proposal` complète la répartition enregistrée ; la garder, c'est l'envoyer
à `PUT roster`. Ceux qui sont déjà dans un groupe y restent. Un inscrit retrouve le groupe où il tenait
le même rôle dans le dernier raid publié, non annulé, de même `instance` (sauf `other`) et de même
guilde, avant celui-ci (`previousStartsAt`), si le gestionnaire peut voir ce raid. Les autres sont
placés par les règles de `raids/rules.ts`, d'après leur spécialisation. Les présents passent avant les
« peut-être » et, parmi chacun, les joueurs à placer avant les remplaçants ; le surplus devient
remplaçant. Le calcul est sans hasard : redemander donne la même proposition.

**Publication.** Avant, `roster` vaut null pour un simple joueur. Après, les changements sont visibles
immédiatement. Un gestionnaire voit toujours `roster`.

**Discord.** Une guilde se relie à un channel par l'adresse d'un webhook, que donnent et retirent ceux qui
peuvent la configurer (403 ou 404 sinon, comme pour ses réglages). Une adresse que Discord ne connaît pas
donne 400 `unknown_webhook`. Elle suffit pour publier dans le channel : c'est un secret, que l'API ne rend
jamais et n'écrit pas dans ses journaux. `hasDiscord` dit seulement s'il y en a une.

`POST discord` publie un raid réservé à cette guilde : une annonce la première fois, un rappel ensuite, avec
la date, les présents par rôle et le lien. Le message ne notifie personne, même si le titre contient une
mention. Les inscriptions doivent être ouvertes (409 `signups_closed`), et la guilde reliée à un webhook qui
existe encore (409 `no_webhook`). `postedAt` est la date du dernier message lue dans `discord` : si un autre
est parti depuis, ou est en train de partir, 409 `stale_discord`. Discord en panne donne 502
`discord_unavailable` ; un refus que réessayer ne changera pas, comme celui d'un forum, 502
`discord_refused`. Rien n'est alors noté comme publié. Un gestionnaire sorti de la guilde garde son raid,
mais ne publie plus sur son Discord (403 `forbidden`). `discord` vaut null pour qui ne peut pas publier, ou
sans webhook. Le dernier message ne compte que pour le webhook qui l'a publié : après un changement de
channel ou de guilde, le raid est de nouveau à annoncer.

**Historique.** Il sert aux bilans d'activité ; aucune route ne le donne tel quel. La base garde deux ans
chaque changement de réponse ou de spécialisation, retraits compris (`signup_log`), et chaque changement de
date, de statut ou de publication (`raid_log`). Elle garde sans limite une copie des inscrits et des groupes
à l'heure du raid (`raid_runs`), que les changements suivants ne touchent pas. Un raid annulé avant son heure
n'est pas copié ; un raid déplacé après son heure l'est pour chaque date. Cette copie dit ce qui était prévu,
pas qui est venu. Le personnage y est un lien, vide si ses données Blizzard ont été purgées ; le joueur et sa
spécialisation restent.

**Activité.** Deux bilans des 8 dernières semaines, du mercredi au mardi, celle en cours comprise ; seul le
noyau d'une guilde peut remonter plus loin. Un raid compte une fois son heure passée. Décalé, c'est toujours
le même raid : il compte une seule fois, à sa date actuelle, et ses copies à d'autres dates sont ignorées.
Les chiffres viennent de la copie prise à l'heure du raid ; demander un bilan copie d'abord les raids tout
juste passés. Un raid annulé, même après son heure, ne compte que dans les annulés, eux-mêmes compris dans
les prévus. On compte par joueur, d'après les inscrits présents : l'app ne sait pas qui est venu.

L'activité d'une guilde est visible par tous ses membres actuels, quel que soit leur rang ; pour les autres,
404 `not_found`. Un raid compte pour la guilde à laquelle il était réservé à son heure, un raid ouvert pour
aucune. `raids` compte ceux qui n'ont pas été annulés ; la suite ne porte que sur eux. `average` est la
moyenne, raid par raid, des inscrits présents rapportés à la taille du raid ; elle dépasse 1 quand ils sont
plus nombreux que les places. `shortages` compte les raids qui avaient moins de tanks, ou de soigneurs, que
le minimum de `raids/rules.ts`.

`core.members` nomme les membres actuels inscrits présents au moins 3 des 4 dernières semaines où la guilde a
eu un raid non annulé, même plus anciennes que le bilan ; `core.since` est le mercredi qui ouvre la plus
ancienne. `core` est null si `raids` vaut 0, la guilde étant à l'arrêt, ou si elle n'a pas encore eu 4 de ces
semaines : `raidWeeks` dit combien elle en a eu, 4 au plus. C'est le seul détail par joueur : ni désistement,
ni absence, ni taux, ni classement.

L'activité d'un joueur n'est donnée qu'à lui, pas à ses officiers. Elle compte les raids non annulés où il
était inscrit présent, toutes guildes et raids ouverts compris. Un personnage effacé reste compté, sous sa
classe. `placed` ne porte que sur les raids dont les groupes étaient publiés à leur heure : le joueur
découvrirait sinon un brouillon. `lateWithdrawals` compte les raids où il était inscrit présent à un moment
des 24 heures d'avant, et absent ou retiré à l'heure dite. Un raid passé à sa date actuelle moins de 24
heures avant elle n'en donne aucun : la nouvelle date ne va pas forcément au joueur, ou il avait prévenu à
temps pour l'ancienne. Créer un raid aussi tard, ou changer alors son statut ou sa publication, n'est pas le
décaler. Les raids antérieurs à l'historique sont copiés dans leur état du moment, et leurs désistements sont
inconnus.

**Fiches.** Équipement, spécialisations, métiers et statistiques. La fiche d'un personnage se montre à
son joueur, aux membres de sa guilde, et aux gestionnaires d'un raid où il est inscrit ; pour les autres,
404 `not_found`. Dans un raid, `sheetVisible` le dit pour chaque inscrit. Un personnage n'a pas de fiche
avant le niveau 10 et une première déconnexion du jeu : 404 `sheet_unavailable`. Une fiche de plus de 15
minutes est vérifiée à l'ouverture, et n'est relue que si le joueur a rejoué. Se connecter, ce que fait
« Actualiser depuis Battle.net », fait relire en entier les fiches de ses propres personnages à leur
prochaine ouverture, sans attendre ni l'un ni l'autre. Blizzard en panne : la dernière fiche connue, que
date `checkedAt`, ou 502 `blizzard_unavailable`. Une partie manquante garde sa dernière valeur et sera
redemandée. Un objet déjà vu n'est plus demandé, sauf tous les 7 jours tant que son niveau ou son icône
manque.

**Équipement.** Moyenne des niveaux connus, hors chemise, tabard et munitions (`SHIRT`, `TABARD`,
`AMMO`) ; `countedItems` compte les pièces hors ces trois emplacements, `epicItems` les épiques et
légendaires parmi elles. Un niveau vient de Blizzard ou, pour les objets qu'il ne publie pas, de WoWSims,
dont les données sont relues chaque jour ; en cas de panne, les derniers niveaux connus restent. Un objet
qu'aucun des deux ne connaît manque à la moyenne : `knownItemLevels` est alors inférieur à `countedItems`.

**Détails d'une pièce.** `details` reprend, sur la fiche seulement, ce que dit l'infobulle du jeu :
restrictions, emplacement et type, arme, armure, statistiques, effets, ensemble, classes et niveau requis.
Ce sont les textes de Blizzard, déjà en français et affichables tels quels, lus avec l'équipement sans
requête de plus. Ce qu'il ne donne pas vaut null ou une liste vide, et ne s'affiche pas. WoWSims ne le
complète pas : il ignore les statistiques aléatoires de la pièce portée.

**Statistiques.** `statistics` donne, sur la fiche seulement, les totaux de la feuille de personnage du
jeu : la valeur finale, équipement compris. Ils datent de la dernière déconnexion et comptent les effets
alors actifs, sans que Blizzard dise lesquels : un joueur qui sort sous le mal de résurrection paraît très
affaibli. null tant que Blizzard n'en a donné aucune ; une fiche enregistrée avant que l'app ne les lise
les reçoit après la prochaine partie du joueur. Toucher, critique, hâte, expertise, esquive, parade et
blocage sont des pourcentages. Les dégâts valent null sans arme, et `manaRegen` pour qui n'a pas de mana.
