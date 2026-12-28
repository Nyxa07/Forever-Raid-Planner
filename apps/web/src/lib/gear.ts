import type { Gear } from '@frp/shared';

const isComplete = ({ knownItemLevels, countedItems }: Gear) => knownItemLevels === countedItems;

/** « ilvl 68 », ou « ilvl ≈ 68 » s'il manque le niveau d'une pièce. */
export function averageLabel(gear: Gear): string {
  if (gear.averageItemLevel === null) return 'ilvl inconnu';
  return `ilvl ${isComplete(gear) ? '' : '≈ '}${Math.round(gear.averageItemLevel)}`;
}

/** Pièces épiques et, s'il en manque, pièces dont le niveau est connu ; vide s'il n'y a rien à dire. */
export function piecesLabel(gear: Gear): string {
  const { knownItemLevels, countedItems, epicItems } = gear;
  const parts = [
    !isComplete(gear) && `${knownItemLevels}/${countedItems} pièces connues`,
    epicItems > 0 && `${epicItems} ${epicItems > 1 ? 'épiques' : 'épique'}`,
  ];
  return parts.filter(Boolean).join(', ');
}
