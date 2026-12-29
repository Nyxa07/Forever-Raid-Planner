import {
  type Attendance,
  type ItemDetails,
  type Role,
  SPECS,
  type SpecId,
  type Statistics,
  specsOf,
} from '@frp/shared';
import type {
  BlizzardCharacter,
  BlizzardGuild,
  BlizzardItem,
  BlizzardSheet,
  GuildMember,
  WornItem,
} from '../src/blizzard/client.ts';

/**
 * Marque tout ce qui est fictif : comptes, codes de connexion et slugs. Blizzard n'en renvoie jamais
 * de tels, et n'est donc jamais interrogé pour un joueur fictif. De même, les identifiants de
 * personnages, de guildes et d'objets sont négatifs.
 */
export const FICTIONAL = 'fictif:';

const CLASSES = {
  guerrier: { classId: 1, className: 'Guerrier', raceName: 'Humain' },
  paladin: { classId: 2, className: 'Paladin', raceName: 'Nain' },
  chasseur: { classId: 3, className: 'Chasseur', raceName: 'Elfe de la nuit' },
  voleur: { classId: 4, className: 'Voleur', raceName: 'Gnome' },
  prêtre: { classId: 5, className: 'Prêtre', raceName: 'Humain' },
  chaman: { classId: 7, className: 'Chaman', raceName: 'Nain' },
  mage: { classId: 8, className: 'Mage', raceName: 'Gnome' },
  démoniste: { classId: 9, className: 'Démoniste', raceName: 'Humain' },
  druide: { classId: 11, className: 'Druide', raceName: 'Elfe de la nuit' },
};
type ClassName = keyof typeof CLASSES;

interface FictionalGuild extends BlizzardGuild {
  /** Ce que son onglet Activité permet de voir, pour la page de connexion. */
  hint: string;
}

const fictionalGuild = (id: number, name: string, slug: string, hint: string): FictionalGuild => ({
  id,
  name,
  slug: `${FICTIONAL}${slug}`,
  hint,
});

export const GUILD = fictionalGuild(
  -1,
  'Les Veilleurs',
  'veilleurs',
  'un ou deux raids par semaine, dont des annulés et un décalé',
);
export const OTHER_GUILD = fictionalGuild(
  -2,
  'La Cendre et le Givre',
  'cendre',
  'un raid toutes les trois semaines : son noyau remonte plus loin que le bilan',
);
export const NEW_GUILD = fictionalGuild(
  -3,
  'Les Premiers Pas',
  'pas',
  'débute : pas encore assez de semaines de raids pour un noyau',
);
export const UNSTEADY_GUILD = fictionalGuild(
  -4,
  'Les Intermittents',
  'intermittents',
  'un raid par semaine, mais personne d’assez régulier pour le noyau',
);
export const CANCELLED_GUILD = fictionalGuild(
  -5,
  'Le Dernier Rempart',
  'rempart',
  'tous ses raids récents sont annulés',
);
export const STOPPED_GUILD = fictionalGuild(
  -6,
  'Les Endormis',
  'endormis',
  "à l'arrêt : aucun raid depuis plus de huit semaines",
);
/** Les mêmes joueurs s'y retrouvent, chacun avec un personnage par guilde. */
const SMALL_GUILDS = [NEW_GUILD, UNSTEADY_GUILD, CANCELLED_GUILD, STOPPED_GUILD];
export const GUILDS = [GUILD, OTHER_GUILD, ...SMALL_GUILDS];

/** Rang de simple membre, sous les officiers et les vétérans. */
const MEMBER_RANK = 3;

interface Alt {
  className: ClassName;
  /** Celle du personnage principal, sauf mention contraire. */
  guild?: BlizzardGuild;
  rank?: number;
}

const inSmallGuilds = (className: ClassName, rank?: number): Alt[] =>
  SMALL_GUILDS.map((guild) => ({ className, guild, rank }));

interface Traits {
  /** Réponse au raid à composer ; null si le joueur n'y a pas encore répondu. */
  attendance: Attendance | null;
  comment: string;
  /** Ses autres personnages, simples membres sauf mention contraire. */
  alts: Alt[];
  guild: BlizzardGuild | null;
  /** Rang de son personnage principal. */
  rank: number;
  /**
   * Avec quoi il a joué les raids passés de la guilde principale : un personnage effacé depuis ou, sans
   * `className`, le même, parti depuis.
   */
  former?: { className?: ClassName; spec: SpecId };
  /** Ce que ce joueur permet d'essayer : il figure alors en tête de la page de connexion. */
  hint?: string;
  /** Fiche illisible : partage désactivé par le joueur, ou Blizzard en panne. */
  sheet: 'shown' | 'hidden' | 'down';
}

type PlayerRow = [
  pseudo: string,
  name: string,
  surname: string,
  className: ClassName,
  /** Sans elle, le joueur n'est inscrit nulle part : il découvre l'app sans avoir répondu. */
  spec: SpecId | null,
  traits?: Partial<Traits>,
];

const ROWS: PlayerRow[] = [
  // Les deux premiers sont le GM et un officier de la guilde : ils créent les raids.
  [
    'Brisefer',
    'Aldric',
    'Brisefer',
    'guerrier',
    'warrior-protection',
    {
      alts: [{ className: 'prêtre' }],
      rank: 0,
      hint: 'GM : un raid à composer, un brouillon, un raid passé',
    },
  ],
  [
    'Morwen',
    'Morwen',
    'Valdor',
    'paladin',
    'paladin-protection',
    { rank: 1, hint: 'officier : un raid publié, un complet, un annulé' },
  ],
  [
    'Griffes',
    'Oursonne',
    'Clairbois',
    'druide',
    'druid-feral-tank',
    {
      alts: [{ className: 'voleur', guild: OTHER_GUILD }, ...inSmallGuilds('guerrier', 0)],
      hint: 'un personnage dans chaque guilde, GM des quatre petites : pour passer de l’une à l’autre',
    },
  ],
  ['Muraille', 'Hadrien', 'Grandmur', 'guerrier', 'warrior-protection'],
  ['Bouclier', 'Éadric', 'Boisdefer', 'paladin', 'paladin-protection', { attendance: 'maybe' }],
  [
    'Élowën',
    'Élowën',
    'Aubépine',
    'prêtre',
    'priest-holy',
    {
      hint: 'membre, avec des inscriptions et un désistement',
      comment: 'Je peux passer ombre si on est trop de soigneurs',
    },
  ],
  [
    'Totem',
    'Kaldur',
    'Pierrelame',
    'chaman',
    'shaman-restoration',
    { alts: [{ className: 'chasseur' }] },
  ],
  ['Sève', 'Sylvaine', 'Racine', 'druide', 'druid-restoration'],
  ['Lumière', 'Théodric', 'Saintclair', 'paladin', 'paladin-holy'],
  ['Pansement', 'Isaura', 'Doucemain', 'prêtre', 'priest-discipline'],
  [
    'Marée',
    'Naïa',
    'Vague',
    'chaman',
    'shaman-restoration',
    { attendance: 'maybe', comment: 'Réponse mardi, ça dépend du boulot' },
  ],
  ['Aurore', 'Clémence', 'Aubeclaire', 'prêtre', 'priest-holy', { attendance: 'absent' }],
  ['Rosée', 'Fougère', 'Vertfeuille', 'druide', 'druid-restoration', { attendance: null }],
  ['Cierge', 'Anselme', 'Blanchepierre', 'paladin', 'paladin-holy', { attendance: 'maybe' }],
  ['Source', 'Ondin', 'Clairruisseau', 'chaman', 'shaman-restoration', { attendance: null }],
  ['Barthélémy-le-Très-Patient', 'Barthélémy', 'Quatrevents-Montclair', 'mage', 'mage-frost'],
  ['Givre', 'Liora', 'Froideflamme', 'mage', 'mage-fire'],
  ['Pyro', 'Cendre', 'Vif', 'mage', 'mage-arcane', { alts: [{ className: 'démoniste' }] }],
  ['Carquois', 'Fenris', 'Longtrait', 'chasseur', 'hunter-marksmanship'],
  ['Faucon', 'Maëlle', 'Ventarc', 'chasseur', 'hunter-beast-mastery'],
  ['Ombrelin', 'Sicaire', 'Ombrelin', 'voleur', 'rogue-combat', { sheet: 'hidden' }],
  [
    'Lamefine',
    'Ysolde',
    'Lamefine',
    'voleur',
    'rogue-assassination',
    {
      comment:
        "Arrive vers 21 h, gardez-moi une place jusqu'au deuxième boss si possible. Sinon banc.",
    },
  ],
  ['Pacte', 'Malvina', 'Noirpacte', 'démoniste', 'warlock-destruction'],
  ['Braise', 'Corvin', 'Sangsue', 'démoniste', 'warlock-affliction', { sheet: 'down' }],
  ['Hache', 'Borin', 'Hachegrise', 'guerrier', 'warrior-fury'],
  ['Rempart', 'Garance', 'Acier', 'guerrier', 'warrior-arms', { alts: [{ className: 'paladin' }] }],
  ['Vengeur', 'Roland', 'Jugement', 'paladin', 'paladin-retribution'],
  ['Foudre', 'Orage', 'Tonnecime', 'chaman', 'shaman-elemental'],
  ['Plume', 'Séléné', 'Hibou', 'druide', 'druid-balance', { hint: 'membre, parfois remplaçant' }],
  ['Silence', 'Nocturne', 'Murmure', 'prêtre', 'priest-shadow', { attendance: 'maybe' }],
  ['Piège', 'Rust', 'Collet', 'chasseur', 'hunter-survival', { attendance: 'maybe' }],
  [
    'Vacances',
    'Ondine',
    'Rivage',
    'mage',
    'mage-frost',
    { attendance: 'absent', comment: 'En vacances' },
  ],
  [
    'Dodo',
    'Pip',
    'Songe',
    'voleur',
    'rogue-subtlety',
    { attendance: 'absent', hint: 'aucun raid à son actif, mais un désistement' },
  ],
  [
    'Comète',
    'Astrid',
    'Filante',
    'mage',
    'mage-fire',
    {
      attendance: null,
      hint: 'deux retraits de dernière minute qui ne comptent pas : raid décalé, puis réinscription',
    },
  ],
  ['Étincelle', 'Tilda', 'Rouage', 'mage', 'mage-arcane', { attendance: null }],
  ['Flèche', 'Gwendal', 'Hautbois', 'chasseur', 'hunter-marksmanship', { attendance: null }],
  ['Traque', 'Ilyana', 'Piste-Longue', 'chasseur', 'hunter-beast-mastery', { attendance: null }],
  ['Dague', 'Milo', 'Courtelame', 'voleur', 'rogue-combat', { attendance: null }],
  ['Fiole', 'Vespera', 'Aconit', 'voleur', 'rogue-assassination', { attendance: null }],
  ['Diablotin', 'Mordane', 'Suie', 'démoniste', 'warlock-demonology', { attendance: null }],
  ['Charge', 'Ragnar', 'Poingdacier', 'guerrier', 'warrior-fury', { attendance: null }],
  ['Rage', 'Hilda', 'Rougecrin', 'guerrier', 'warrior-arms', { attendance: null }],
  ['Séisme', 'Durgan', 'Rochefendue', 'chaman', 'shaman-enhancement', { attendance: null }],
  ['Croc', 'Feuille', 'Rôdelune', 'druide', 'druid-feral-melee', { attendance: null }],
  [
    'Nouveau',
    'Ulric',
    'Premierpas',
    'guerrier',
    null,
    { alts: [{ className: 'mage' }], rank: 4, hint: "recrue qui n'a encore répondu à aucun raid" },
  ],
  // Le premier de cette guilde crée son raid, invisible des autres joueurs.
  [
    'Cendrelune',
    'Ysaline',
    'Cendrelune',
    'guerrier',
    'warrior-protection',
    {
      guild: OTHER_GUILD,
      rank: 0,
      hint: "GM d'une autre guilde, dont les groupes n'ont jamais été publiés",
    },
  ],
  [
    'Baume',
    'Orphée',
    'Miel',
    'prêtre',
    'priest-discipline',
    { guild: OTHER_GUILD, alts: inSmallGuilds('druide') },
  ],
  [
    'Glaçon',
    'Boréal',
    'Engelure',
    'mage',
    'mage-frost',
    { guild: OTHER_GUILD, alts: inSmallGuilds('chasseur') },
  ],
  [
    'Tison',
    'Scorie',
    'Charbon',
    'démoniste',
    'warlock-destruction',
    { guild: OTHER_GUILD, alts: inSmallGuilds('mage') },
  ],
  [
    'Épine',
    'Ronce',
    'Griffeterre',
    'druide',
    'druid-balance',
    { guild: OTHER_GUILD, alts: inSmallGuilds('voleur') },
  ],
  [
    'Étranger',
    'Vagn',
    'Lointain',
    'voleur',
    null,
    { guild: null, hint: 'sans guilde : ne voit que les raids ouverts par leur lien' },
  ],
  [
    'Phénix',
    'Solal',
    'Renaissant',
    'chaman',
    'shaman-enhancement',
    {
      former: { className: 'druide', spec: 'druid-balance' },
      hint: 'a effacé le personnage de ses raids passés',
    },
  ],
  [
    'Exilé',
    'Tancrède',
    'Sansterre',
    'chasseur',
    'hunter-survival',
    {
      guild: null,
      former: { spec: 'hunter-survival' },
      hint: 'a quitté la guilde : garde son activité, mais sort du noyau',
    },
  ],
];

function character(
  id: number,
  name: string,
  surname: string,
  className: ClassName,
  level: number,
  guild: BlizzardGuild | null,
): BlizzardCharacter {
  return {
    id,
    name,
    surname,
    slug: `${FICTIONAL}${-id}`,
    level,
    ...CLASSES[className],
    faction: 'ALLIANCE',
    rulesetName: 'Normal',
    guild,
  };
}

const ALT_SURNAMES = ['Second', 'Tiers', 'Quart', 'Quint', 'Sixte'];

export const PLAYERS = ROWS.map(([pseudo, name, surname, className, spec, traits], i) => {
  const { alts, guild, former, ...rest }: Traits = {
    attendance: 'present',
    comment: '',
    alts: [],
    guild: GUILD,
    rank: MEMBER_RANK,
    sheet: 'shown',
    ...traits,
  };
  const main = character(-1 - i, name, surname, className, 60, guild);
  const others = alts.map((alt, n) => ({
    rank: alt.rank ?? MEMBER_RANK,
    character: character(
      -1001 - 100 * n - i,
      name,
      ALT_SURNAMES[n] ?? '',
      alt.className,
      20 + (i % 40),
      alt.guild ?? guild,
    ),
  }));
  return {
    ...rest,
    /** Identifiant de compte, qui sert aussi de code de connexion et de jeton. */
    bnetId: `${FICTIONAL}${i + 1}`,
    battletag: `${pseudo}#${1001 + i}`,
    pseudo,
    spec,
    role: spec && SPECS[spec].role,
    main,
    others,
    characters: [main, ...others.map((alt) => alt.character)],
    former: former && {
      spec: former.spec,
      character: former.className
        ? character(-3001 - i, name, 'Disparu', former.className, 60, GUILD)
        : { ...main, guild: GUILD },
    },
  };
});
export type Player = (typeof PLAYERS)[number];

/**
 * Ajouté aux personnages d'un vrai compte, pour qu'il voie les raids de la guilde fictive. De bas
 * niveau : l'app propose d'abord le plus haut. Unique : avec deux vrais comptes sur la même base, il
 * suit le dernier connecté. Officier, pour essayer les réglages de la guilde.
 */
export const RECRUIT = character(-9999, 'Recrue', 'Fictive', 'paladin', 10, GUILD);

/** Membres de la guilde dont le joueur n'utilise pas l'app. Les derniers sont trop jeunes pour une fiche. */
const GUESTS: [name: string, surname: string, className: ClassName, level: number][] = [
  ['Perrin', 'Cendrebois', 'chasseur', 60],
  ['Solène', 'Brumeval', 'prêtre', 60],
  ['Gaspard', 'Tournevis', 'mage', 60],
  ['Yseult', 'Noirépine', 'démoniste', 58],
  ['Bertille', 'Fontclaire', 'paladin', 52],
  ['Oswin', 'Marteau', 'guerrier', 47],
  ['Lison', 'Futaie', 'druide', 33],
  ['Anatole', 'Petitpas', 'voleur', 9],
  ['Capucine', 'Tourbière', 'chaman', 4],
];

export const GUILD_GUESTS = GUESTS.map(([name, surname, className, level], i) =>
  character(-2001 - i, name, surname, className, level, GUILD),
);

const RANKS = new Map([
  [RECRUIT.id, 1],
  ...PLAYERS.flatMap(({ main, rank, others }) => [
    [main.id, rank] as const,
    ...others.map((alt) => [alt.character.id, alt.rank] as const),
  ]),
]);

/** Spécialisation avec laquelle un joueur s'inscrit sur un autre personnage que le principal. */
export const altSpec = ({ classId }: BlizzardCharacter) => specsOf(classId).at(-1);

/** Membres d'une guilde fictive, tels que Blizzard les listerait. */
export function fictionalMembers(guildId: number): GuildMember[] {
  return [...PLAYERS.flatMap(({ characters }) => characters), RECRUIT, ...GUILD_GUESTS]
    .filter(({ guild }) => guild?.id === guildId)
    .map(({ guild: _, raceName: __, rulesetName: ___, ...member }) => ({
      ...member,
      rank: RANKS.get(member.id) ?? MEMBER_RANK,
    }));
}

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

/** De quoi voir chaque ligne de l'infobulle ; chemise et tabard n'ont que leur emplacement. */
function detailsOf(slot: string, slotName: string): ItemDetails {
  const bare: ItemDetails = {
    restrictions: [],
    position: slotName,
    type: null,
    weapon: null,
    armor: null,
    stats: [],
    effects: [],
    set: null,
    requirements: [],
  };
  if (slot === 'SHIRT' || slot === 'TABARD') return bare;
  const worn = {
    ...bare,
    restrictions: ['Lié quand ramassé', 'Unique'],
    stats: [
      { text: '+18 Endurance', isBonus: false },
      { text: '+14 Score de crit.', isBonus: true },
    ],
    effects: ['Equipé : Vitesse de monture augmentée de 3%.'],
    requirements: ['Niveau 60 requis'],
  };
  if (slot === 'MAIN_HAND') {
    const weapon = {
      damage: 'Dégâts : 113 - 170',
      speed: 'Vitesse 3,50',
      dps: '(40,4 dégâts par seconde)',
    };
    return { ...worn, position: 'Deux mains', type: 'Epée', weapon };
  }
  const bonuses = [
    { text: 'Complet : +8 à toutes les résistances.', isActive: true },
    { text: "(6) Ensemble : +40 à la puissance d'attaque.", isActive: false },
  ];
  return { ...worn, armor: 'Armure : 150', set: { name: 'Tenue du veilleur (5/8)', bonuses } };
}

/** Arbres de talents d'une classe, avec leurs vrais identifiants. */
const treesOf = (classId: number) => {
  const specs = Object.values(SPECS).filter((spec) => spec.classId === classId);
  return [...new Map(specs.map(({ treeId, name }) => [treeId, name.replace(/ \(.*/, '')]))];
};
const CHOSEN_TREES = new Map(
  PLAYERS.map(({ main, spec }) => [main.id, spec && SPECS[spec].treeId]),
);

const PROFESSIONS = ['Forge', 'Alchimie', 'Couture', 'Minage', 'Herboristerie', 'Enchantement'];

const RESOURCES: Record<number, string> = { 1: 'Rage', 4: 'Énergie' };
const HUNTER = 3;

/** Statistiques plausibles pour ce rôle, plus ou moins bonnes selon l'identifiant du personnage. */
function statisticsOf({ id, classId, level }: BlizzardCharacter, role: Role): Statistics {
  const quality = (level / 60) * (0.9 + (-id % 5) / 20);
  const scaled = (value: number) => Math.round(value * quality);
  const percent = (value: number) => Math.round(value * quality * 100) / 100;
  const damage = (min: number, max: number) => ({ min: scaled(min), max: scaled(max) });
  const isTank = role === 'tank';
  const isMelee = isTank || role === 'melee';
  const isHunter = classId === HUNTER;
  const isCaster = !isMelee && !isHunter;
  const resource = RESOURCES[classId];
  return {
    health: scaled(isTank ? 7400 : isMelee ? 4800 : 4000),
    resource: resource
      ? { name: resource, max: 100 }
      : { name: 'Mana', max: scaled(isCaster ? 5800 : 3200) },
    strength: scaled(isMelee ? 260 : 40),
    agility: scaled(isHunter ? 340 : isMelee ? 150 : 45),
    stamina: scaled(isTank ? 400 : 190),
    intellect: scaled(isCaster ? 290 : 70),
    spirit: scaled(role === 'healer' ? 270 : 80),
    armor: scaled(isTank ? 7300 : isMelee ? 3200 : 900),
    defense: isTank ? 300 + scaled(65) : level * 5,
    dodge: percent(isTank ? 12 : 6),
    parry: isMelee ? percent(isTank ? 13 : 5) : 0,
    block: isTank ? percent(13) : 0,
    melee: {
      mainHand: damage(210, 290),
      offHand: role === 'melee' && id % 2 === 0 ? damage(100, 140) : null,
      attackPower: scaled(isMelee ? 780 : 120),
      hit: percent(isMelee ? 7.4 : 1),
      crit: percent(isMelee ? 17 : 4),
      haste: 0,
      expertise: isMelee ? percent(3.6) : 0,
    },
    ranged: {
      weapon: isHunter ? damage(420, 470) : null,
      attackPower: isHunter ? scaled(1150) : 0,
      hit: percent(isHunter ? 6.8 : 1),
      crit: percent(isHunter ? 19 : 4),
      haste: isHunter ? 15 : 0,
    },
    spells: {
      power: isCaster ? scaled(role === 'healer' ? 230 : 380) : 0,
      healing: isCaster ? scaled(role === 'healer' ? 720 : 380) : 0,
      hit: percent(isCaster ? 5 : 1),
      crit: percent(isCaster ? 9 : 3),
      haste: 0,
      penetration: role === 'ranged' && isCaster ? 10 : 0,
    },
    manaRegen: resource
      ? null
      : { resting: scaled(isCaster ? 210 : 90), casting: role === 'healer' ? scaled(115) : 0 },
    resistances: {
      fire: scaled(isTank ? 60 : 13),
      nature: scaled(23),
      frost: 0,
      shadow: scaled(8),
      arcane: 0,
    },
  };
}

/** Fiche tirée de l'identifiant du personnage : variée, mais toujours la même pour chacun. */
export function sheetOf(character: BlizzardCharacter): BlizzardSheet {
  const { id, classId, level } = character;
  const trees = treesOf(classId);
  const tree = (index: number, points: number) => {
    const [treeId, name] = trees[index % trees.length] ?? [0, '?'];
    return { id: treeId, name, points };
  };
  // Un joueur inscrit a joué en dernier la spécialisation qu'il a choisie.
  const chosen = trees.findIndex(([treeId]) => treeId === CHOSEN_TREES.get(id));
  const active = chosen === -1 ? -id : chosen;
  const role = Object.values(SPECS).find(({ treeId }) => treeId === tree(active, 0).id)?.role;
  const specialization = (isActive: boolean, main: number) => ({
    isActive,
    trees: [
      tree(main, Math.max(1, level - 29)),
      tree(main + 1, Math.max(1, Math.floor(level / 3))),
    ],
  });
  const profession = (index: number, isPrimary = true) => ({
    name: PROFESSIONS[index % PROFESSIONS.length] ?? '?',
    level: Math.min(300, level * 5 - (-id % 4) * 5),
    maxLevel: 300,
    isPrimary,
  });
  return {
    equipment: SLOTS.map(([slot, slotName, name], i): WornItem => {
      const roll = (-id * 7 + i * 5) % 19;
      const cosmetic = slot === 'SHIRT' || slot === 'TABARD';
      return {
        slot,
        slotName,
        itemId: -(i * 100 + (cosmetic ? 99 : roll) + 1),
        name,
        quality: cosmetic ? 'COMMON' : roll > 11 ? 'EPIC' : roll > 3 ? 'RARE' : 'UNCOMMON',
        itemLevel: null,
        enchantments: roll % 5 === 1 ? ['+8 Endurance'] : [],
        details: detailsOf(slot, slotName),
      };
    }),
    specializations: [
      specialization(true, active),
      ...(id % 2 === 0 ? [specialization(false, active + 1)] : []),
    ],
    professions: [
      profession(-id),
      profession(-id + 1),
      { name: 'Cuisine', level: level * 3, maxLevel: 300, isPrimary: false },
    ],
    statistics: role ? statisticsOf(character, role) : null,
  };
}

/** Objet d'une fiche fictive : son identifiant porte son tirage. */
export function itemOf(id: number): BlizzardItem {
  const roll = (-id - 1) % 100;
  if (roll === 99) return { level: 1, iconUrl: ICON };
  return {
    level: 55 + roll,
    iconUrl: roll % 6 === 0 ? null : ICON,
  };
}
