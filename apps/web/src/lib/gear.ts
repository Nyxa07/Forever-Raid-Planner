import type { Gear } from '@frp/shared';

export function averageLabel({ averageItemLevel }: Gear): string {
  return averageItemLevel === null ? 'ilvl inconnu' : `ilvl ≈ ${Math.round(averageItemLevel)}`;
}

/** Ce qui permet de juger la moyenne : le niveau des meilleures pièces est souvent inconnu. */
export function piecesLabel({ knownItemLevels, countedItems, epicItems }: Gear): string {
  const epics = epicItems > 0 && `${epicItems} ${epicItems > 1 ? 'épiques' : 'épique'}`;
  return [`${knownItemLevels}/${countedItems} pièces connues`, epics].filter(Boolean).join(', ');
}
