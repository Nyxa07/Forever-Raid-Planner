import { expect, it } from 'vitest';
import { fetchItemLevels } from '../src/wowsims.ts';

const item = (id: number, ilvl: unknown) => ({ id, name: '', scalingOptions: { 0: { ilvl } } });
/** Faux GitHub : le contenu de chaque fichier, ou un code d'échec. */
const github = (files: Record<string, unknown>): typeof fetch => {
  return async (input) => {
    const body = files[String(input).split('/').at(-1) ?? ''];
    if (typeof body === 'number') return new Response('échec', { status: body });
    return Response.json(body);
  };
};

it('réunit les niveaux des deux fichiers, sans les objets illisibles', async () => {
  const levels = await fetchItemLevels(
    github({
      'db.json': { items: [item(1, 70), item(2, 'cassé'), { id: 3 }], zones: [] },
      'leftover_db.json': { items: [item(4, 12)] },
    }),
  );
  expect([...levels]).toEqual([
    [1, 70],
    [4, 12],
  ]);
});

it('échoue plutôt que de rendre une liste incomplète', async () => {
  const good = { items: [item(1, 70)] };
  for (const bad of [404, {}, { items: [] }, { items: [{ id: 1, ilvl: 70 }] }]) {
    const files = github({ 'db.json': good, 'leftover_db.json': bad });
    await expect(fetchItemLevels(files)).rejects.toThrow();
  }
});
