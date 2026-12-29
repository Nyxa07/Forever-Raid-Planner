import type { GuildActivity, GuildDetail, GuildMember } from '@frp/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it } from 'vitest';
import { guildActivityQuery } from '../lib/activity.ts';
import { guildsQuery } from '../lib/guilds.ts';
import { GuildPage } from './GuildPage.tsx';

const guild = (id: number, name: string, member: string): GuildDetail => ({
  id,
  name,
  members: [{ id, fullName: member, className: 'Mage', level: 60, sheet: null } as GuildMember],
  settings: { raidRank: 1, settingsRank: 1 },
  myRank: 1,
  canConfigure: true,
  hasDiscord: false,
  syncing: false,
});
const veilleurs = guild(5, 'Veilleurs', 'Aldric');
const rivaux = guild(9, 'Rivaux', 'Ysaline');

/** Page à cette adresse, telle que la voit le joueur de ces guildes, activité lue à cette heure. */
function show(
  address: string,
  guilds: GuildDetail[],
  activity?: GuildActivity,
  readAt = '2026-12-28T11:00:00Z',
): string {
  const client = new QueryClient();
  client.setQueryData(guildsQuery.queryKey, guilds);
  client.setQueryData(guildActivityQuery(5).queryKey, activity, { updatedAt: Date.parse(readAt) });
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

  it('propose de relier un Discord, ou de ne plus le relier', () => {
    const none = show('/guilde/5/reglages', [veilleurs]);
    expect(none).toContain('Adresse du webhook');
    expect(none).not.toContain('Ne plus relier Discord');
    const linked = show('/guilde/5/reglages', [{ ...veilleurs, hasDiscord: true }]);
    expect(linked).toContain('Relier un autre channel');
    expect(linked).toContain('Ne plus relier Discord');
  });

  it("n'offre les réglages qu'à ceux qui peuvent configurer la guilde", () => {
    const member = { ...veilleurs, canConfigure: false };
    expect(show('/guilde/5', [veilleurs])).toContain('href="/guilde/5/reglages"');
    expect(show('/guilde/5', [member])).not.toContain('Réglages');
    expect(show('/guilde/5/reglages', [member])).not.toContain('Qui peut créer un raid');
  });
});

describe('activité', () => {
  const week = (start: string, planned: number, cancelled = 0) => ({ start, planned, cancelled });
  const activity: GuildActivity = {
    weeks: [week('2026-12-23', 3, 1), week('2026-12-16', 1), week('2026-12-09', 0)],
    raids: 3,
    raidWeeks: 4,
    fill: [
      { instance: 'hyjal-summit', raids: 2, average: 1.15 },
      { instance: 'onyxia', raids: 1, average: 0.5 },
    ],
    shortages: { tank: 2, healer: 0 },
    core: { since: '2026-10-14', members: [{ userId: 1, name: 'Élowën' }] },
  };
  const member = { ...veilleurs, canConfigure: false };
  /** Le texte de l'onglet, sans balises et avec des espaces ordinaires. */
  const text = (activity: GuildActivity, readAt?: string) =>
    show('/guilde/5/activite', [member], activity, readAt)
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ');

  it('montre à tout membre les raids, le remplissage, les manques et le noyau', () => {
    const page = text(activity);
    expect(page).toContain('3 prévus, dont 1 annulé');
    expect(page).toMatch(/Sommet d'Hyjal \(2 raids\) 115 %.*Repaire d'Onyxia \(1 raid\) 50 %/);
    expect(page).toMatch(/Tanks 2 raids sur 3.*Soigneurs Aucun raid/);
    expect(page).toContain('Élowën');
  });

  it('dit depuis quand compte le noyau, qui peut remonter avant le bilan', () => {
    expect(text(activity)).toContain(
      'au moins 3 des 4 dernières semaines de raids, depuis le 14 octobre.',
    );
    // Sans l'année, on lirait un jour à venir.
    const back = { ...activity, core: { since: '2025-12-31', members: [] } };
    expect(text(back)).toContain('depuis le 31 décembre 2025.');
  });

  it("écrit l'année du noyau dès le 1er janvier à Paris, même si la semaine a commencé avant", () => {
    const newYear = { ...activity, weeks: [week('2026-12-30', 1), ...activity.weeks] };
    expect(text(newYear, '2026-12-31T22:59:00Z')).toContain('depuis le 14 octobre.');
    expect(text(newYear, '2026-12-31T23:00:00Z')).toContain('depuis le 14 octobre 2026.');
  });

  it('ne nomme chaque rôle qu’une fois aux lecteurs d’écran', () => {
    const html = show('/guilde/5/activite', [member], activity);
    expect(html).toContain('Tanks');
    expect(html).not.toContain('aria-label="Tank"');
    expect(html).not.toContain('aria-label="Soin"');
  });

  it('explique ce qui manque au lieu de montrer des zéros', () => {
    const empty = {
      raids: 0,
      raidWeeks: 0,
      fill: [],
      shortages: { tank: 0, healer: 0 },
      core: null,
    };
    const none = text({ weeks: [week('2026-12-23', 0)], ...empty });
    expect(none).toContain('Aucun raid réservé à la guilde');
    expect(none).not.toContain('Noyau régulier');

    const cancelled = text({ weeks: [week('2026-12-23', 1, 1)], ...empty });
    expect(cancelled).toContain('1 prévu, annulé');
    expect(cancelled).toContain('Tous les raids de cette période ont été annulés');
    expect(cancelled).not.toContain('Tanks');

    expect(text({ ...activity, raidWeeks: 2, core: null })).toContain(
      "Il faut 4 semaines avec un raid non annulé, il y en a 2 pour l'instant.",
    );
    expect(text({ ...activity, core: { since: '2026-10-14', members: [] } })).toContain(
      'Aucun membre',
    );
  });
});
