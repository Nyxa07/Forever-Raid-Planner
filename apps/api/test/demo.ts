/**
 * Essai de l'app à plusieurs, sans Battle.net : base en mémoire et comptes fictifs. Volontairement
 * hors de `src/`, pour qu'aucun réglage du vrai serveur ne permette de contourner la connexion.
 */
import { fileURLToPath } from 'node:url';
import {
  type Attendance,
  fromParisInput,
  type RaidInput,
  ROLE_LABELS,
  type Role,
  toParisInput,
} from '@frp/shared';
import { createServer } from 'vite';
import { buildApp } from '../src/app.ts';
import { upsertUser } from '../src/auth/sessions.ts';
import {
  type BlizzardCharacter,
  type BlizzardClient,
  type BlizzardItem,
  characterSlug,
} from '../src/blizzard/client.ts';
import { importCharacters } from '../src/characters/store.ts';
import { type Db, openDb } from '../src/db/index.ts';
import { createRaid, publishRoster, saveRoster, saveSignup } from '../src/raids/commands.ts';
import { getRaid } from '../src/raids/queries.ts';

const API_PORT = 4110;
const WEB_PORT = 8110;
// Sous-domaine propre à la démo : les cookies de localhost sont communs à tous ses ports, et la démo
// déconnecterait sinon de « npm run dev ».
const API_URL = `http://demo.localhost:${API_PORT}`;
const WEB_URL = `http://demo.localhost:${WEB_PORT}`;
const DAY_MS = 86_400_000;

const CLASSES = {
  1: ['Guerrier', 'Humain'],
  2: ['Paladin', 'Nain'],
  3: ['Chasseur', 'Elfe de la nuit'],
  4: ['Voleur', 'Gnome'],
  5: ['Prêtre', 'Humain'],
  7: ['Chaman', 'Nain'],
  8: ['Mage', 'Gnome'],
  9: ['Démoniste', 'Humain'],
  11: ['Druide', 'Elfe de la nuit'],
} as const;
type ClassId = keyof typeof CLASSES;

interface Player {
  pseudo: string;
  name: string;
  surname: string;
  classId: ClassId;
  /** Sans rôle, le joueur n'est inscrit nulle part : il découvre l'app sans avoir répondu. */
  role?: Role;
  attendance?: Attendance;
  comment?: string;
  alt?: ClassId;
  outsider?: boolean;
}

const GUILD = { guildId: 1, guildName: 'Les Veilleurs' };

const PLAYERS: [Player, ...Player[]] = [
  // Le premier est l'officier : il crée les raids.
  { pseudo: 'Brisefer', name: 'Aldric', surname: 'Brisefer', classId: 1, role: 'tank', alt: 5 },
  { pseudo: 'Morwen', name: 'Morwen', surname: 'Valdor', classId: 2, role: 'tank' },
  { pseudo: 'Griffes', name: 'Oursonne', surname: 'Clairbois', classId: 11, role: 'tank', alt: 4 },
  {
    pseudo: 'Élowën',
    name: 'Élowën',
    surname: 'Aubépine',
    classId: 5,
    role: 'healer',
    comment: 'Je peux passer ombre si on est trop de soigneurs',
  },
  { pseudo: 'Totem', name: 'Kaldur', surname: 'Pierrelame', classId: 7, role: 'healer', alt: 3 },
  { pseudo: 'Sève', name: 'Sylvaine', surname: 'Racine', classId: 11, role: 'healer' },
  { pseudo: 'Lumière', name: 'Théodric', surname: 'Saintclair', classId: 2, role: 'healer' },
  { pseudo: 'Pansement', name: 'Isaura', surname: 'Doucemain', classId: 5, role: 'healer' },
  {
    pseudo: 'Marée',
    name: 'Naïa',
    surname: 'Vague',
    classId: 7,
    role: 'healer',
    attendance: 'maybe',
    comment: 'Réponse mardi, ça dépend du boulot',
  },
  {
    pseudo: 'Barthélémy-le-Très-Patient',
    name: 'Barthélémy',
    surname: 'Quatrevents-Montclair',
    classId: 8,
    role: 'dps',
  },
  { pseudo: 'Givre', name: 'Liora', surname: 'Froideflamme', classId: 8, role: 'dps' },
  { pseudo: 'Pyro', name: 'Cendre', surname: 'Vif', classId: 8, role: 'dps', alt: 9 },
  { pseudo: 'Carquois', name: 'Fenris', surname: 'Longtrait', classId: 3, role: 'dps' },
  { pseudo: 'Faucon', name: 'Maëlle', surname: 'Ventarc', classId: 3, role: 'dps' },
  { pseudo: 'Ombrelin', name: 'Sicaire', surname: 'Ombrelin', classId: 4, role: 'dps' },
  {
    pseudo: 'Lamefine',
    name: 'Ysolde',
    surname: 'Lamefine',
    classId: 4,
    role: 'dps',
    comment:
      "Arrive vers 21 h, gardez-moi une place jusqu'au deuxième boss si possible. Sinon banc.",
  },
  { pseudo: 'Pacte', name: 'Malvina', surname: 'Noirpacte', classId: 9, role: 'dps' },
  { pseudo: 'Braise', name: 'Corvin', surname: 'Sangsue', classId: 9, role: 'dps' },
  { pseudo: 'Hache', name: 'Borin', surname: 'Hachegrise', classId: 1, role: 'dps' },
  { pseudo: 'Rempart', name: 'Garance', surname: 'Acier', classId: 1, role: 'dps', alt: 2 },
  { pseudo: 'Vengeur', name: 'Roland', surname: 'Jugement', classId: 2, role: 'dps' },
  { pseudo: 'Foudre', name: 'Orage', surname: 'Tonnecime', classId: 7, role: 'dps' },
  { pseudo: 'Plume', name: 'Séléné', surname: 'Hibou', classId: 11, role: 'dps' },
  {
    pseudo: 'Silence',
    name: 'Nocturne',
    surname: 'Murmure',
    classId: 5,
    role: 'dps',
    attendance: 'maybe',
  },
  {
    pseudo: 'Piège',
    name: 'Rust',
    surname: 'Collet',
    classId: 3,
    role: 'dps',
    attendance: 'maybe',
  },
  {
    pseudo: 'Vacances',
    name: 'Ondine',
    surname: 'Rivage',
    classId: 8,
    role: 'dps',
    attendance: 'absent',
    comment: 'En vacances',
  },
  { pseudo: 'Dodo', name: 'Pip', surname: 'Songe', classId: 4, role: 'dps', attendance: 'absent' },
  { pseudo: 'Nouveau', name: 'Ulric', surname: 'Premierpas', classId: 1, alt: 8 },
  { pseudo: 'Étranger', name: 'Vagn', surname: 'Lointain', classId: 4, outsider: true },
];

function character(id: number, player: Player, classId: ClassId, surname: string) {
  const [className, raceName] = CLASSES[classId];
  return {
    id,
    name: player.name,
    surname,
    slug: characterSlug(player.name, surname),
    level: 60,
    classId,
    className,
    raceName,
    faction: 'ALLIANCE',
    rulesetName: 'Normal',
    ...(player.outsider ? { guildId: null, guildName: null } : GUILD),
  } satisfies BlizzardCharacter;
}

const accounts = PLAYERS.map((player, i) => {
  const main = character(1000 + i, player, player.classId, player.surname);
  const alt = player.alt && {
    ...character(2000 + i, player, player.alt, 'Second'),
    level: 20 + i,
  };
  return { ...player, id: String(i + 1), main, characters: alt ? [main, alt] : [main] };
});
type Account = (typeof accounts)[number];

const ICON =
  'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"%3E%3Crect width="8" height="8" fill="%23554433"/%3E%3Cpath d="M4 1 7 4 4 7 1 4z" fill="%23c9a227"/%3E%3C/svg%3E';

const SLOTS: [slot: string, slotName: string, item: string][] = [
  ['HEAD', 'Tête', 'Heaume du veilleur'],
  ['NECK', 'Cou', 'Pendentif de nacre'],
  ['SHOULDER', 'Épaule', 'Spallières de la garde'],
  ['SHIRT', 'Chemise', 'Chemise de lin blanc'],
  ['CHEST', 'Torse', 'Cuirasse du mont'],
  ['WAIST', 'Taille', 'Ceinturon ferré'],
  ['LEGS', 'Jambes', 'Cuissards de cendre'],
  ['FEET', 'Pieds', 'Bottes du marcheur'],
  ['WRIST', 'Poignets', 'Brassards usés'],
  ['HANDS', 'Mains', 'Gants de prise'],
  ['FINGER_1', 'Doigt', 'Anneau du pacte'],
  ['FINGER_2', 'Doigt', 'Chevalière ternie'],
  ['TRINKET_1', 'Bijou', 'Éclat vacillant'],
  ['BACK', 'Dos', 'Cape de brume'],
  ['MAIN_HAND', 'Main droite', 'Lame du crépuscule'],
  ['TABARD', 'Tabard', 'Tabard de guilde'],
];

function equipment(characterId: number): BlizzardItem[] {
  return SLOTS.map(([slot, slotName, name], i) => {
    const roll = (characterId * 7 + i * 5) % 19;
    const cosmetic = slot === 'SHIRT' || slot === 'TABARD';
    return {
      slot,
      slotName,
      itemId: 50_000 + i,
      name,
      quality: cosmetic ? 'COMMON' : roll > 11 ? 'EPIC' : roll > 3 ? 'RARE' : 'UNCOMMON',
      // Comme en vrai, le niveau des objets propres à Forever est souvent inconnu.
      itemLevel: cosmetic ? 1 : roll % 4 === 0 ? null : 55 + roll,
      iconUrl: roll % 6 === 0 ? null : ICON,
      enchantments: roll % 5 === 1 ? ['+8 Endurance'] : [],
    };
  });
}

/** Battle.net simulé : le code de connexion, puis le jeton, sont l'identifiant du compte choisi. */
const accountFor = (token: string): Account => {
  const account = accounts.find((a) => a.id === token);
  if (!account) throw new Error('compte de démonstration inconnu');
  return account;
};
const battletag = ({ pseudo, id }: Account) => `${pseudo}#${1000 + Number(id)}`;

const characterList = ({ characters }: Account) => ({ characters, complete: true });

const blizzard: BlizzardClient = {
  authorizeUrl: (state) => `${API_URL}/demo/authorize?${new URLSearchParams({ state })}`,
  exchangeCode: async (code) => accountFor(code).id,
  account: async (token) => ({ id: token, battletag: battletag(accountFor(token)) }),
  accountCharacters: async (token) => characterList(accountFor(token)),
  character: async () => null,
  equipment: async (slug) => {
    // Deux joueurs montrent les cas d'échec : partage désactivé, et Blizzard en panne.
    if (slug.startsWith('sicaire')) return null;
    if (slug.startsWith('corvin')) throw new Error('panne simulée');
    const found = accounts.flatMap((a) => a.characters).find((c) => c.slug === slug);
    return found ? equipment(found.id) : null;
  },
};

/** Enregistre les données de départ par les mêmes règles que l'API, et renvoie le raid à venir. */
function seed(db: Db, now: Date): string {
  const daysFromNow = (days: number) => new Date(now.getTime() + days * DAY_MS);
  const evening = (days: number) =>
    fromParisInput(`${toParisInput(daysFromNow(days).toISOString()).slice(0, 10)}T20:30`);

  const members = accounts.map((account) => {
    const user = upsertUser(db, account.id, battletag(account), now);
    importCharacters(db, user.id, characterList(account), now);
    return { ...account, userId: user.id };
  });
  const officerId = members[0]?.userId ?? 0;

  const openRaid = (input: Pick<RaidInput, 'title' | 'startsAt' | 'description'>, at: Date) => {
    const id = createRaid(
      db,
      officerId,
      { instance: 'hyjal-summit', raidSize: 20, guildId: GUILD.guildId, ...input },
      at,
    );
    for (const { userId, main, role, attendance = 'present', comment = '' } of members) {
      if (role) saveSignup(db, id, userId, { characterId: main.id, role, attendance, comment }, at);
    }
    return id;
  };

  const pastId = openRaid(
    { title: 'Hyjal, première visite', startsAt: evening(-3), description: '' },
    daysFromNow(-10),
  );
  const { signups } = getRaid(db, pastId, officerId, now);
  const ids = (attendance: Attendance) =>
    signups.filter((s) => s.attendance === attendance).map((s) => s.id);
  const present = ids('present');
  // Les inscrits sont rangés par rôle : les distribuer un à un équilibre les groupes.
  const groups = [0, 1, 2, 3].map((index) => ({
    name: `Groupe ${index + 1}`,
    signupIds: present.slice(0, 20).filter((_, i) => i % 4 === index),
  }));
  const bench = [...present.slice(20), ...ids('maybe')];
  saveRoster(db, pastId, officerId, { groups, bench, version: 0 });
  publishRoster(db, pastId, officerId, true);

  return openRaid(
    {
      title: "Sommet d'Hyjal du soir",
      startsAt: evening(5),
      description: 'Invitations dès 20 h 15.\nPrévoir potions et résistance au feu.',
    },
    now,
  );
}

/** Tient lieu de page d'autorisation Battle.net. */
function authorizePage(state: string): string {
  const items = accounts.map(({ id, pseudo, main, role, outsider }, i) => {
    const query = new URLSearchParams({ code: id, state }).toString().replace('&', '&amp;');
    const unanswered = outsider ? 'hors guilde' : 'pas encore inscrit';
    const label = i === 0 ? 'officier' : role ? ROLE_LABELS[role] : unanswered;
    return `<li><a href="/auth/callback?${query}">${pseudo}</a> <small>${main.name} ${main.surname}, ${main.className}, ${label}</small></li>`;
  });
  return `<!doctype html>
<html lang="fr">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>Comptes de démonstration</title>
<style>
  body { font: 16px/1.8 system-ui; max-width: 40rem; margin: 2rem auto; padding: 0 1rem; }
  small { color: #666; }
</style>
<h1>Choisis un compte fictif</h1>
<p>Cette page remplace Battle.net pendant la démo.</p>
<ul>
${items.join('\n')}
</ul>
</html>`;
}

const db = openDb(':memory:');
const raidId = seed(db, new Date());
const app = await buildApp(
  { db, blizzard, config: { webUrl: WEB_URL, behindProxy: false }, now: () => new Date() },
  { level: 'warn' },
);
app.get<{ Querystring: { state?: string } }>('/demo/authorize', (req, reply) =>
  reply.type('text/html').send(authorizePage(req.query.state ?? '')),
);
await app.listen({ port: API_PORT, host: 'localhost' });

process.env.API_PORT = String(API_PORT);
process.env.WEB_PORT = String(WEB_PORT);
const web = await createServer({
  root: fileURLToPath(new URL('../../web', import.meta.url)),
  // Cache à part : partager celui de « npm run dev » perturberait un front déjà lancé.
  cacheDir: fileURLToPath(new URL('../../../node_modules/.vite-demo', import.meta.url)),
});
await web.listen();

console.log(`
Démo : ${WEB_URL} (raid d'exemple : ${WEB_URL}/raids/${raidId})
Une fenêtre privée par joueur permet d'être plusieurs à la fois.
`);
