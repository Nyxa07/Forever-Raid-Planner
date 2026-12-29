import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router';
import { expect, it } from 'vitest';
import { type Tab, Tabs } from './Tabs.tsx';

const list = { path: '', label: 'Liste', content: 'Mes personnages' };
const activity = { path: 'activite', label: 'Mon activité', content: 'Mes raids' };

const show = (address: string, tabs: Tab[]) =>
  renderToStaticMarkup(
    <MemoryRouter initialEntries={[address]}>
      <Routes>
        <Route
          path="/personnages/:tab?"
          element={<Tabs label="Rubriques" page="/personnages" tabs={tabs} />}
        />
      </Routes>
    </MemoryRouter>,
  );

it("montre le contenu de l'adresse et marque son onglet", () => {
  const current = (html: string) => html.match(/<a[^>]*aria-current="page"[^>]*>([^<]*)/)?.[1];
  const page = show('/personnages', [list, activity]);
  expect(current(page)).toBe('Liste');
  expect(page).toMatch(/Mes personnages$/);
  const tab = show('/personnages/activite', [list, activity]);
  expect(current(tab)).toBe('Mon activité');
  expect(tab).toMatch(/Mes raids$/);
});

it('laisse sans onglets une page à un seul contenu', () => {
  expect(show('/personnages', [list])).toBe('Mes personnages');
});
