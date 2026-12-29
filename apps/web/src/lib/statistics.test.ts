import { SPECS, type SpecId, type Specialization, type Statistics } from '@frp/shared';
import { describe, expect, it } from 'vitest';
import { viewStatistics } from './statistics.ts';

const STATISTICS: Statistics = {
  health: 8114,
  resource: { name: 'Mana', max: 6018 },
  strength: 293,
  agility: 141,
  stamina: 447,
  intellect: 309,
  spirit: 284,
  armor: 7448,
  defense: 375,
  dodge: 11.981247,
  parry: 13,
  block: 12.5,
  melee: {
    mainHand: { min: 220.69, max: 296.59 },
    offHand: null,
    attackPower: 774,
    hit: 6.2,
    crit: 15.09,
    haste: 0.99999905,
    expertise: 4.9,
  },
  ranged: { weapon: null, attackPower: 1140, hit: 7.7, crit: 20.22, haste: 15 },
  spells: { power: 262, healing: 749, hit: 4, crit: 7.49, haste: 0, penetration: 2 },
  manaRegen: { resting: 219, casting: 115 },
  resistances: { fire: 13, nature: 43, frost: 0, shadow: 8, arcane: 0 },
};

/** Ce que montre la fiche d'un personnage de cette spécialisation, espaces insécables remplacées. */
function view(spec: SpecId | null, statistics: Statistics | null = STATISTICS) {
  const playing = (id: SpecId, isActive: boolean): Specialization => ({
    isActive,
    trees: [{ id: SPECS[id].treeId, name: '', points: 31 }],
  });
  const specializations = spec ? [playing('priest-holy', false), playing(spec, true)] : [];
  const shown = viewStatistics({ specializations, statistics });
  const read = (rows: { label: string; value: string }[]) =>
    rows.map(({ label, value }) => `${label} : ${value.replace(/\s/g, ' ')}`);
  return (
    shown && {
      main: read(shown.main),
      groups: Object.fromEntries(shown.groups.map(({ title, rows }) => [title, read(rows)])),
    }
  );
}

describe('viewStatistics', () => {
  it('met en tête ce qui compte pour la spécialisation active', () => {
    expect(view('warrior-protection')?.main).toEqual([
      'Vie : 8 114',
      'Armure : 7 448',
      'Défense : 375',
      'Esquive : 12 %',
      'Parade : 13 %',
      'Blocage : 12,5 %',
    ]);
    expect(view('priest-discipline')?.main).toEqual([
      'Mana : 6 018',
      'Puissance des soins : 749',
      'Intelligence : 309',
      'Esprit : 284',
      'Régén. de mana (5 s) : 219, 115 en incantant',
      'Critique des sorts : 7,5 %',
    ]);
    expect(view('rogue-combat')?.main).toEqual([
      "Puissance d'attaque : 774",
      'Toucher : 6,2 %',
      'Critique : 15,1 %',
      'Expertise : 4,9 %',
    ]);
    expect(view('hunter-survival')?.main).toEqual([
      "Puissance d'attaque à distance : 1 140",
      'Toucher à distance : 7,7 %',
      'Critique à distance : 20,2 %',
    ]);
    expect(view('mage-fire')?.main).toEqual([
      'Puissance des sorts : 262',
      'Toucher des sorts : 4 %',
      'Critique des sorts : 7,5 %',
      'Intelligence : 309',
    ]);
  });

  it('montre une fois chaque statistique des deux rôles de Combat farouche', () => {
    const both = ['warrior-protection', 'rogue-combat'] as const;
    const expected = new Set(both.flatMap((spec) => view(spec)?.main));
    expect(view('druid-feral-tank')?.main).toEqual([...expected]);
  });

  it('range le reste par groupe, sans répéter ce qui est en tête', () => {
    expect(view('warrior-protection')?.groups).toEqual({
      Caractéristiques: [
        'Mana : 6 018',
        'Force : 293',
        'Agilité : 141',
        'Endurance : 447',
        'Intelligence : 309',
        'Esprit : 284',
      ],
      Mêlée: [
        'Dégâts, main droite : 221 – 297',
        "Puissance d'attaque : 774",
        'Toucher : 6,2 %',
        'Critique : 15,1 %',
        'Hâte : 1 %',
        'Expertise : 4,9 %',
      ],
      Distance: [
        "Puissance d'attaque à distance : 1 140",
        'Toucher à distance : 7,7 %',
        'Critique à distance : 20,2 %',
        'Hâte à distance : 15 %',
      ],
      Sorts: [
        'Puissance des sorts : 262',
        'Puissance des soins : 749',
        'Toucher des sorts : 4 %',
        'Critique des sorts : 7,5 %',
        'Hâte des sorts : 0 %',
        'Pénétration des sorts : 2',
        'Régén. de mana (5 s) : 219, 115 en incantant',
      ],
      Résistances: ['Feu : 13', 'Nature : 43', 'Givre : 0', 'Ombre : 8', 'Arcanes : 0'],
    });
  });

  it('ne met rien en tête sans talent, et ne montre rien sans statistiques', () => {
    expect(view(null)?.main).toEqual([]);
    expect(Object.keys(view(null)?.groups ?? {})).toEqual([
      'Caractéristiques',
      'Défense',
      'Mêlée',
      'Distance',
      'Sorts',
      'Résistances',
    ]);
    expect(view('mage-fire', null)).toBeNull();
  });
});
