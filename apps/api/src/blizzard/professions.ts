/** L'API nomme les métiers en anglais, même en français : leurs noms en jeu, par identifiant. */
const PROFESSIONS: Record<number, string> = {
  129: 'Secourisme',
  164: 'Forge',
  165: 'Travail du cuir',
  171: 'Alchimie',
  182: 'Herboristerie',
  185: 'Cuisine',
  186: 'Minage',
  197: 'Couture',
  202: 'Ingénierie',
  333: 'Enchantement',
  356: 'Pêche',
  393: 'Dépeçage',
};

export const professionName = (id: number, given?: string | null) =>
  PROFESSIONS[id] ?? given ?? 'Métier inconnu';
