import type { Attendance, Role } from '@frp/shared';
import type {
  BlizzardCharacter,
  BlizzardGuild,
  BlizzardItem,
  BlizzardSheet,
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

export const GUILD = { id: -1, name: 'Les Veilleurs', slug: `${FICTIONAL}veilleurs` };
export const OTHER_GUILD = { id: -2, name: 'La Cendre et le Givre', slug: `${FICTIONAL}cendre` };

interface Traits {
  /** Réponse au raid à composer ; null si le joueur n'y a pas encore répondu. */
  attendance: Attendance | null;
  comment: string;
  /** Classe d'un second personnage. */
  alt?: ClassName;
  guild: BlizzardGuild | null;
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
  /** Sans rôle, le joueur n'est inscrit nulle part : il découvre l'app sans avoir répondu. */
  role: Role | null,
  traits?: Partial<Traits>,
];

const ROWS: PlayerRow[] = [
  // Les deux premiers sont les officiers de la guilde : ils créent les raids.
  [
    'Brisefer',
    'Aldric',
    'Brisefer',
    'guerrier',
    'tank',
    { alt: 'prêtre', hint: 'officier : un raid à composer, un brouillon, un raid passé' },
  ],
  [
    'Morwen',
    'Morwen',
    'Valdor',
    'paladin',
    'tank',
    { hint: 'autre officier : un raid publié, un complet, un annulé' },
  ],
  ['Griffes', 'Oursonne', 'Clairbois', 'druide', 'tank', { alt: 'voleur' }],
  ['Muraille', 'Hadrien', 'Grandmur', 'guerrier', 'tank'],
  ['Bouclier', 'Éadric', 'Boisdefer', 'paladin', 'tank', { attendance: 'maybe' }],
  [
    'Élowën',
    'Élowën',
    'Aubépine',
    'prêtre',
    'healer',
    {
      hint: 'membre, avec des inscriptions',
      comment: 'Je peux passer ombre si on est trop de soigneurs',
    },
  ],
  ['Totem', 'Kaldur', 'Pierrelame', 'chaman', 'healer', { alt: 'chasseur' }],
  ['Sève', 'Sylvaine', 'Racine', 'druide', 'healer'],
  ['Lumière', 'Théodric', 'Saintclair', 'paladin', 'healer'],
  ['Pansement', 'Isaura', 'Doucemain', 'prêtre', 'healer'],
  [
    'Marée',
    'Naïa',
    'Vague',
    'chaman',
    'healer',
    { attendance: 'maybe', comment: 'Réponse mardi, ça dépend du boulot' },
  ],
  ['Aurore', 'Clémence', 'Aubeclaire', 'prêtre', 'healer', { attendance: 'absent' }],
  ['Rosée', 'Fougère', 'Vertfeuille', 'druide', 'healer', { attendance: null }],
  ['Cierge', 'Anselme', 'Blanchepierre', 'paladin', 'healer', { attendance: 'maybe' }],
  ['Source', 'Ondin', 'Clairruisseau', 'chaman', 'healer', { attendance: null }],
  ['Barthélémy-le-Très-Patient', 'Barthélémy', 'Quatrevents-Montclair', 'mage', 'dps'],
  ['Givre', 'Liora', 'Froideflamme', 'mage', 'dps'],
  ['Pyro', 'Cendre', 'Vif', 'mage', 'dps', { alt: 'démoniste' }],
  ['Carquois', 'Fenris', 'Longtrait', 'chasseur', 'dps'],
  ['Faucon', 'Maëlle', 'Ventarc', 'chasseur', 'dps'],
  ['Ombrelin', 'Sicaire', 'Ombrelin', 'voleur', 'dps', { sheet: 'hidden' }],
  [
    'Lamefine',
    'Ysolde',
    'Lamefine',
    'voleur',
    'dps',
    {
      comment:
        "Arrive vers 21 h, gardez-moi une place jusqu'au deuxième boss si possible. Sinon banc.",
    },
  ],
  ['Pacte', 'Malvina', 'Noirpacte', 'démoniste', 'dps'],
  ['Braise', 'Corvin', 'Sangsue', 'démoniste', 'dps', { sheet: 'down' }],
  ['Hache', 'Borin', 'Hachegrise', 'guerrier', 'dps'],
  ['Rempart', 'Garance', 'Acier', 'guerrier', 'dps', { alt: 'paladin' }],
  ['Vengeur', 'Roland', 'Jugement', 'paladin', 'dps'],
  ['Foudre', 'Orage', 'Tonnecime', 'chaman', 'dps'],
  ['Plume', 'Séléné', 'Hibou', 'druide', 'dps'],
  ['Silence', 'Nocturne', 'Murmure', 'prêtre', 'dps', { attendance: 'maybe' }],
  ['Piège', 'Rust', 'Collet', 'chasseur', 'dps', { attendance: 'maybe' }],
  ['Vacances', 'Ondine', 'Rivage', 'mage', 'dps', { attendance: 'absent', comment: 'En vacances' }],
  ['Dodo', 'Pip', 'Songe', 'voleur', 'dps', { attendance: 'absent' }],
  ['Comète', 'Astrid', 'Filante', 'mage', 'dps', { attendance: null }],
  ['Étincelle', 'Tilda', 'Rouage', 'mage', 'dps', { attendance: null }],
  ['Flèche', 'Gwendal', 'Hautbois', 'chasseur', 'dps', { attendance: null }],
  ['Traque', 'Ilyana', 'Piste-Longue', 'chasseur', 'dps', { attendance: null }],
  ['Dague', 'Milo', 'Courtelame', 'voleur', 'dps', { attendance: null }],
  ['Fiole', 'Vespera', 'Aconit', 'voleur', 'dps', { attendance: null }],
  ['Diablotin', 'Mordane', 'Suie', 'démoniste', 'dps', { attendance: null }],
  ['Charge', 'Ragnar', 'Poingdacier', 'guerrier', 'dps', { attendance: null }],
  ['Rage', 'Hilda', 'Rougecrin', 'guerrier', 'dps', { attendance: null }],
  ['Séisme', 'Durgan', 'Rochefendue', 'chaman', 'dps', { attendance: null }],
  ['Croc', 'Feuille', 'Rôdelune', 'druide', 'dps', { attendance: null }],
  [
    'Nouveau',
    'Ulric',
    'Premierpas',
    'guerrier',
    null,
    { alt: 'mage', hint: "membre qui n'a encore répondu à aucun raid" },
  ],
  // Le premier de cette guilde crée son raid, invisible des autres joueurs.
  [
    'Cendrelune',
    'Ysaline',
    'Cendrelune',
    'guerrier',
    'tank',
    { guild: OTHER_GUILD, hint: "officier d'une autre guilde" },
  ],
  ['Baume', 'Orphée', 'Miel', 'prêtre', 'healer', { guild: OTHER_GUILD }],
  ['Glaçon', 'Boréal', 'Engelure', 'mage', 'dps', { guild: OTHER_GUILD }],
  ['Tison', 'Scorie', 'Charbon', 'démoniste', 'dps', { guild: OTHER_GUILD }],
  ['Épine', 'Ronce', 'Griffeterre', 'druide', 'dps', { guild: OTHER_GUILD }],
  [
    'Étranger',
    'Vagn',
    'Lointain',
    'voleur',
    null,
    { guild: null, hint: 'sans guilde : ne voit que les raids ouverts par leur lien' },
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

export const PLAYERS = ROWS.map(([pseudo, name, surname, className, role, traits], i) => {
  const { alt, guild, ...rest }: Traits = {
    attendance: 'present',
    comment: '',
    guild: GUILD,
    sheet: 'shown',
    ...traits,
  };
  const main = character(-1 - i, name, surname, className, 60, guild);
  const second = alt && character(-1001 - i, name, 'Second', alt, 20 + (i % 40), guild);
  return {
    ...rest,
    /** Identifiant de compte, qui sert aussi de code de connexion et de jeton. */
    bnetId: `${FICTIONAL}${i + 1}`,
    battletag: `${pseudo}#${1001 + i}`,
    pseudo,
    role,
    main,
    characters: second ? [main, second] : [main],
  };
});
export type Player = (typeof PLAYERS)[number];

/**
 * Ajouté aux personnages d'un vrai compte, pour qu'il voie les raids de la guilde fictive. De bas
 * niveau : l'app propose d'abord le plus haut. Unique : avec deux vrais comptes sur la même base, il
 * suit le dernier connecté.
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

type Tree = [id: number, name: string];
/** Arbres de talents de chaque classe, avec leurs vrais identifiants : les règles des groupes les lisent. */
const TREES: Record<number, [Tree, Tree, Tree]> = {
  1: [
    [26, 'Armes'],
    [256, 'Fureur'],
    [257, 'Protection'],
  ],
  2: [
    [594, 'Sacré'],
    [267, 'Protection'],
    [184, 'Vindicte'],
  ],
  3: [
    [50, 'Maîtrise des bêtes'],
    [163, 'Précision'],
    [51, 'Survie'],
  ],
  4: [
    [253, 'Assassinat'],
    [38, 'Combat'],
    [39, 'Finesse'],
  ],
  5: [
    [613, 'Discipline'],
    [56, 'Sacré'],
    [78, "Magie de l'ombre"],
  ],
  7: [
    [375, 'Combat élémentaire'],
    [373, 'Amélioration'],
    [374, 'Restauration'],
  ],
  8: [
    [237, 'Arcane'],
    [8, 'Feu'],
    [6, 'Givre'],
  ],
  9: [
    [355, 'Affliction'],
    [354, 'Démonologie'],
    [593, 'Destruction'],
  ],
  11: [
    [574, 'Equilibre'],
    [134, 'Combat farouche'],
    [573, 'Restauration'],
  ],
};
const PROFESSIONS = ['Forge', 'Alchimie', 'Couture', 'Minage', 'Herboristerie', 'Enchantement'];

/** Fiche tirée de l'identifiant du personnage : variée, mais toujours la même pour chacun. */
export function sheetOf({ id, classId, level }: BlizzardCharacter): BlizzardSheet {
  const tree = (index: number, points: number) => {
    const [id, name] = TREES[classId]?.[index % 3] ?? [0, '?'];
    return { id, name, points };
  };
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
      };
    }),
    specializations: [
      specialization(true, -id),
      ...(id % 2 === 0 ? [specialization(false, -id + 1)] : []),
    ],
    professions: [
      profession(-id),
      profession(-id + 1),
      { name: 'Cuisine', level: level * 3, maxLevel: 300, isPrimary: false },
    ],
  };
}

/** Objet d'une fiche fictive : son identifiant porte son tirage. */
export function itemOf(id: number): BlizzardItem {
  const roll = (-id - 1) % 100;
  if (roll === 99) return { level: 1, iconUrl: ICON };
  return {
    // Comme en vrai, le niveau des objets propres à Forever est souvent inconnu.
    level: roll % 4 === 0 ? null : 55 + roll,
    iconUrl: roll % 6 === 0 ? null : ICON,
  };
}
