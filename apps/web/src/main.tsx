import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, Link } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { Layout } from './components/Layout.tsx';
import { Button } from './components/ui.tsx';
import './index.css';
import { RequestError } from './lib/api.ts';
import { refusedSession, sessionQuery } from './lib/session.ts';
import { CharactersPage } from './pages/CharactersPage.tsx';
import { EditRaidPage } from './pages/EditRaidPage.tsx';
import { GuildPage } from './pages/GuildPage.tsx';
import { NewRaidPage } from './pages/NewRaidPage.tsx';
import { RaidPage } from './pages/RaidPage.tsx';
import { RaidsPage } from './pages/RaidsPage.tsx';
import { RosterPage } from './pages/RosterPage.tsx';

/** Session expirée en cours de route : proposer de se reconnecter, sans quitter la page. */
function onError(error: Error) {
  if (error instanceof RequestError && error.status === 401) {
    queryClient.setQueryData(sessionQuery.queryKey, refusedSession);
  }
}

const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError }),
  mutationCache: new MutationCache({ onError }),
  defaultOptions: {
    queries: {
      // Inutile de réessayer un refus : seules les pannes peuvent se résoudre seules.
      retry: (count, err) =>
        count < 2 && !(err instanceof RequestError && err.status >= 400 && err.status < 500),
    },
  },
});

const router = createBrowserRouter([
  {
    element: <Layout />,
    errorElement: <Crashed />,
    children: [
      { path: '/', element: <RaidsPage /> },
      { path: '/raids/nouveau', element: <NewRaidPage /> },
      { path: '/raids/:id', element: <RaidPage /> },
      { path: '/raids/:id/modifier', element: <EditRaidPage /> },
      { path: '/raids/:id/groupes', element: <RosterPage /> },
      { path: '/guilde/:id?/:tab?', element: <GuildPage /> },
      { path: '/personnages/:tab?', element: <CharactersPage /> },
      { path: '*', element: <NotFound /> },
    ],
  },
]);

function NotFound() {
  return (
    <p>
      Page introuvable.{' '}
      <Link to="/" className="text-accent underline">
        Retour aux raids
      </Link>
    </p>
  );
}

/** Erreur d'affichage imprévue. Après une mise à jour, recharger suffit souvent. */
function Crashed() {
  return (
    <div className="mx-auto max-w-md space-y-4 px-4 py-16 text-center">
      <p>Cette page n'a pas pu s'afficher. Une nouvelle version de l'app est peut-être en ligne.</p>
      <Button onClick={() => window.location.reload()}>Recharger la page</Button>
    </div>
  );
}

const root = document.getElementById('root');
if (!root) throw new Error('#root introuvable');
createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
