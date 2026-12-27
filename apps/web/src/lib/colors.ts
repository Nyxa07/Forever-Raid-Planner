import { CLASS_COLORS } from '@frp/shared';

/** Éclaircit les teintes trop sombres pour rester lisibles sur le fond (bleu, violet). */
const readable = (color: string) => `oklch(from ${color} max(l, 0.7) c h)`;

export function classColor(classId: number): string | undefined {
  const color = CLASS_COLORS[classId];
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
