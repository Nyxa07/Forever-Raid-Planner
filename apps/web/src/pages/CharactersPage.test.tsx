import type { OwnCharacter, PlayerActivity } from '@frp/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router';
import { expect, it } from 'vitest';
import { playerActivityQuery } from '../lib/activity.ts';
import { charactersQuery } from '../lib/characters.ts';
import { CharactersPage } from './CharactersPage.tsx';

const mage = {
  id: 1,
  fullName: 'Aldric',
  classId: 8,
  className: 'Mage',
  level: 60,
} as OwnCharacter;
const activity: PlayerActivity = {
  raids: 5,
  byInstance: [
    { instance: 'hyjal-summit', raids: 4 },
    { instance: 'onyxia', raids: 1 },
  ],
  byCharacter: [
    { character: { id: 1, fullName: 'Aldric' }, classId: 8, raids: 3 },
    { character: null, classId: 1, raids: 2 },
  ],
  byRole: [
    { role: 'ranged', raids: 3 },
    { role: 'tank', raids: 2 },
  ],
  placed: { raids: 4, group: 3, bench: 1 },
  lateWithdrawals: 1,
};

/** Texte de la page à cette adresse, sans balises et avec des espaces ordinaires. */
function show(address: string, activity?: PlayerActivity): string {
  const client = new QueryClient();
  client.setQueryData(charactersQuery.queryKey, [mage]);
  client.setQueryData(playerActivityQuery.queryKey, activity);
  const html = renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[address]}>
        <Routes>
          <Route path="/personnages/:tab?" element={<CharactersPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return html
    .replaceAll('&#x27;', "'")
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ');
}

it('ouvre les personnages, et son activité à côté', () => {
  const page = show('/personnages');
  expect(page).toContain('Aldric');
  expect(page).toContain('Mon activité');
  expect(page).not.toContain('inscrit présent');
});

it('détaille ses raids, sa place dans les groupes et ses désistements', () => {
  const page = show('/personnages/activite', activity);
  expect(page).toContain('5 raids où tu étais inscrit présent');
  expect(page).toMatch(/Sommet d'Hyjal 4 raids.*Repaire d'Onyxia 1 raid/);
  expect(page).toMatch(/Aldric 3 raids.*Guerrier \(personnage effacé\) 2 raids/);
  expect(page).toMatch(/DPS distance 3 raids.*Tank 2 raids/);
  expect(page).toMatch(/En groupe 3 raids sur 4.*Remplaçant 1 raid sur 4/);
  expect(page).toMatch(/Désistements.*1 raid/);
});

it('explique ce qui manque au lieu de montrer des zéros', () => {
  const nothing = { raids: 0, byInstance: [], byCharacter: [], byRole: [], lateWithdrawals: 0 };
  const placed = { raids: 0, group: 0, bench: 0 };
  const none = show('/personnages/activite', { ...nothing, placed });
  expect(none).toContain("Tu n'as été inscrit présent à aucun raid");
  expect(none).not.toContain('Désistements');

  const onlyWithdrawal = show('/personnages/activite', { ...nothing, placed, lateWithdrawals: 1 });
  expect(onlyWithdrawal).toMatch(/aucun raid.*Désistements.*1 raid/);
  expect(onlyWithdrawal).not.toContain('Groupes');

  const quiet = show('/personnages/activite', { ...activity, placed, lateWithdrawals: 0 });
  expect(quiet).toContain('Aucun de ces raids');
  expect(quiet).toMatch(/Désistements.*Aucun/);
});
