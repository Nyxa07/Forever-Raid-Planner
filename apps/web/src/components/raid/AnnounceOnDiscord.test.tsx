import type { RaidDetail } from '@frp/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { AnnounceOnDiscord } from './AnnounceOnDiscord.tsx';

const show = (raid: Pick<RaidDetail, 'discord' | 'signupsOpen'>) =>
  renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <AnnounceOnDiscord raid={{ id: 'raid', ...raid } as RaidDetail} />
    </QueryClientProvider>,
  );

it("propose d'annoncer le raid, puis de relancer en datant le dernier message", () => {
  const first = show({ discord: { postedAt: null }, signupsOpen: true });
  expect(first).toContain('Annoncer sur Discord');
  expect(first).not.toContain('Dernier message');

  const again = show({ discord: { postedAt: '2027-01-11T12:00:00.000Z' }, signupsOpen: true });
  expect(again).toContain('Relancer sur Discord');
  expect(again).toContain('Dernier message : lundi 11 janvier à 13:00');
});

it('ne propose rien sans Discord relié, ni une fois les inscriptions closes', () => {
  expect(show({ discord: null, signupsOpen: true })).toBe('');
  expect(show({ discord: { postedAt: null }, signupsOpen: false })).toBe('');
});
