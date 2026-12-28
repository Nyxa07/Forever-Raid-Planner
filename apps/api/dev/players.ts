import type { Attendance, Role } from '@frp/shared';
import type { BlizzardCharacter, BlizzardItem } from '../src/blizzard/client.ts';

/**
 * Marque tout ce qui est fictif : comptes, codes de connexion et slugs. Blizzard n'en renvoie jamais
 * de tels, et n'est donc jamais interrogé pour un joueur fictif. De même, les identifiants de
 * personnages et de guildes sont négatifs.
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

interface Guild {
  guildId: number | null;
  guildName: string | null;
}
export const GUILD = { guildId: -1, guildName: 'Les Veilleurs' };
export const OTHER_GUILD = { guildId: -2, guildName: 'La Cendre et le Givre' };
const NO_GUILD: Guild = { guildId: null, guildName: null };

interface Traits {
  /** Réponse au raid à composer ; null si le joueur n'y a pas encore répondu. */
  attendance: Attendance | null;
  comment: string;
  /** Classe d'un second personnage. */
  alt?: ClassName;
  guild: Guild;
  /** Ce que ce joueur permet d'essayer : il figure alors en tête de la page de connexion. */
  hint?: string;
  /** Équipement illisible : partage désactivé par le joueur, ou Blizzard en panne. */
  equipment: 'shown' | 'hidden' | 'down';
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
  ['Ombrelin', 'Sicaire', 'Ombrelin', 'voleur', 'dps', { equipment: 'hidden' }],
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
  ['Braise', 'Corvin', 'Sangsue', 'démoniste', 'dps', { equipment: 'down' }],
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
    { guild: NO_GUILD, hint: 'sans guilde : ne voit que les raids ouverts par leur lien' },
  ],
];

function character(
  id: number,
  name: string,
  surname: string,
  className: ClassName,
  level: number,
  guild: Guild,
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
    ...guild,
  };
}

export const PLAYERS = ROWS.map(([pseudo, name, surname, className, role, traits], i) => {
  const { alt, guild, ...rest }: Traits = {
    attendance: 'present',
    comment: '',
    guild: GUILD,
    equipment: 'shown',
    ...traits,
  };
  const main = character(-1 - i, name, surname, className, 60, guild);
  const second = alt && character(-1001 - i, name, 'Second', alt, 20 + i, guild);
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

/** Équipement tiré de l'identifiant du personnage : varié, mais toujours le même pour chacun. */
export function equipmentOf({ id }: BlizzardCharacter): BlizzardItem[] {
  return SLOTS.map(([slot, slotName, name], i) => {
    const roll = (-id * 7 + i * 5) % 19;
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
