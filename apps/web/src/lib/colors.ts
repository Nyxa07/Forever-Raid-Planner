import { CLASSES } from '@frp/shared';

/** Éclaircit les teintes trop sombres pour rester lisibles sur le fond (bleu, violet). */
const readable = (color: string) => `oklch(from ${color} max(l, 0.7) c h)`;

export function classColor(classId: number): string | undefined {
  const color = CLASSES[classId]?.color;
  return color && readable(color);
}

/** Qualités d'objet de Blizzard, avec leur libellé et leur couleur en jeu. */
export const QUALITIES: Record<string, { label: string; color: string }> = {
  POOR: { label: 'Médiocre', color: readable('#9D9D9D') },
  COMMON: { label: 'Commun', color: '#FFFFFF' },
  UNCOMMON: { label: 'Inhabituel', color: '#1EFF00' },
  RARE: { label: 'Rare', color: readable('#0070DD') },
  EPIC: { label: 'Épique', color: readable('#A335EE') },
  LEGENDARY: { label: 'Légendaire', color: readable('#FF8000') },
  ARTIFACT: { label: 'Artéfact', color: '#E6CC80' },
  HEIRLOOM: { label: 'Héritage', color: '#00CCFF' },
};

/** Écoles de magie, dans leur couleur en jeu, indexées comme les résistances de `lib/statistics.ts`. */
export const RESISTANCE_COLORS: Record<string, string> = {
  fire: '#FF8000',
  nature: '#4DFF4D',
  frost: '#80FFFF',
  shadow: '#8080FF',
  arcane: '#FF80FF',
};
