import { z } from 'zod';

/** Données de WoWSims, simulateur libre (licence MIT) : https://github.com/wowsims/forever */
const DATABASE = 'https://raw.githubusercontent.com/wowsims/forever/HEAD/assets/database';
/** Les objets utiles au simulateur, puis les autres. */
const FILES = ['db.json', 'leftover_db.json'];
const TIMEOUT_MS = 30_000;

const database = z.object({ items: z.array(z.unknown()) });
const item = z.object({
  id: z.number().int(),
  scalingOptions: z.object({ 0: z.object({ ilvl: z.number().int().positive() }) }),
});

/** Niveau de chaque objet, par identifiant. */
export type ItemLevels = Map<number, number>;

/**
 * Niveaux de tous les objets de Forever, même ceux que Blizzard ne publie pas. Lève si un fichier manque
 * ou n'a plus le format attendu : ce projet ne garantit ni l'un ni l'autre.
 */
export async function fetchItemLevels(doFetch: typeof fetch = fetch): Promise<ItemLevels> {
  const files = await Promise.all(
    FILES.map(async (file) => {
      const res = await doFetch(`${DATABASE}/${file}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!res.ok) throw new Error(`WoWSims : réponse ${res.status} pour ${file}`);
      const { items } = database.parse(await res.json());
      const readable = items.flatMap((entry) => item.safeParse(entry).data ?? []);
      if (readable.length === 0) throw new Error(`WoWSims : format inattendu de ${file}`);
      return readable;
    }),
  );
  return new Map(files.flat().map(({ id, scalingOptions }) => [id, scalingOptions[0].ilvl]));
}
