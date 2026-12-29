import type { GuildDetail, GuildMember } from '@frp/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it } from 'vitest';
import { guildsQuery } from '../lib/guilds.ts';
import { GuildPage } from './GuildPage.tsx';

const guild = (id: number, name: string, member: string): GuildDetail => ({
  id,
  name,
  members: [{ id, fullName: member, className: 'Mage', level: 60, sheet: null } as GuildMember],
  settings: { raidRank: 1, settingsRank: 1 },
  myRank: 1,
  canConfigure: true,
  syncing: false,
});
const veilleurs = guild(5, 'Veilleurs', 'Aldric');
const rivaux = guild(9, 'Rivaux', 'Ysaline');

/** Page à cette adresse, telle que la voit le joueur de ces guildes. */
function show(address: string, guilds: GuildDetail[]): string {
  const client = new QueryClient();
  client.setQueryData(guildsQuery.queryKey, guilds);
  const html = renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[address]}>
        <Routes>
          <Route path="/guilde/:id?/:tab?" element={<GuildPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return html.replaceAll('&#x27;', "'");
}

it("ne montre que la guilde de l'adresse", () => {
  const page = show('/guilde/9', [veilleurs, rivaux]);
  expect(page).toContain('Ysaline');
  expect(page).not.toContain('Aldric');
});

it("ne dit pas si une guilde existe à qui n'en est pas membre", () => {
  const page = show('/guilde/404', [veilleurs, rivaux]);
  expect(page).toContain("Cette guilde n'existe pas, ou aucun de tes personnages n'en fait partie");
  expect(page).not.toContain('Aldric');
});

it('garde son message pour un joueur sans guilde, quelle que soit la guilde demandée', () => {
  for (const address of ['/guilde', '/guilde/9']) {
    expect(show(address, [])).toContain("Aucun de tes personnages n'est dans une guilde");
  }
});

it('propose de changer de guilde à qui en a plusieurs', () => {
  expect(show('/guilde/9', [veilleurs, rivaux])).toContain(
    '<option value="5">Veilleurs</option><option value="9" selected="">Rivaux</option>',
  );
  expect(show('/guilde/9', [rivaux])).not.toContain('<option');
});

describe('onglets', () => {
  it('ouvre les membres, et les réglages à leur propre adresse', () => {
    const members = show('/guilde/5', [veilleurs]);
    expect(members).toContain('Aldric');
    expect(members).not.toContain('Qui peut créer un raid');

    const settings = show('/guilde/5/reglages', [veilleurs]);
    expect(settings).toContain('Qui peut créer un raid');
    expect(settings).not.toContain('Chercher un membre');
  });

  it("n'offre les réglages qu'à ceux qui peuvent configurer la guilde", () => {
    const member = { ...veilleurs, canConfigure: false };
    expect(show('/guilde/5', [veilleurs])).toContain('href="/guilde/5/reglages"');
    expect(show('/guilde/5', [member])).not.toContain('Réglages');
    expect(show('/guilde/5/reglages', [member])).not.toContain('Qui peut créer un raid');
  });
});
