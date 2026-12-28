import type { RaidDetail } from '@frp/shared';
import { QueryClient } from '@tanstack/react-query';
import { expect, it } from 'vitest';
import { cacheRaid, raidQuery } from './raids.ts';

const raid = (version: number | null, title = 'Hyjal') =>
  ({
    id: 'a',
    title,
    roster: version === null ? null : { groups: [], bench: [], version },
  }) as unknown as RaidDetail;

it('ignore une fiche plus ancienne que celle affichée, et la fait relire', async () => {
  const client = new QueryClient();
  const { queryKey } = raidQuery('a');
  await cacheRaid(client, raid(4));
  await cacheRaid(client, raid(5, 'Reporté'));
  expect(client.getQueryData(queryKey)?.title).toBe('Reporté');

  await cacheRaid(client, raid(4, 'Ancien'));
  expect(client.getQueryData(queryKey)).toMatchObject({ title: 'Reporté', roster: { version: 5 } });
  expect(client.getQueryState(queryKey)?.isInvalidated).toBe(true);
});

it('accepte une fiche sans groupes : leur accès a pu être perdu', async () => {
  const client = new QueryClient();
  await cacheRaid(client, raid(4));
  await cacheRaid(client, raid(null));
  expect(client.getQueryData(raidQuery('a').queryKey)?.roster).toBeNull();
});
