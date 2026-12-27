import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, Link } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { Layout } from './components/Layout.tsx';
import './index.css';
import { meQuery, RequestError } from './lib/api.ts';
import { CharactersPage } from './pages/CharactersPage.tsx';
import { EditRaidPage } from './pages/EditRaidPage.tsx';
import { NewRaidPage } from './pages/NewRaidPage.tsx';
import { RaidPage } from './pages/RaidPage.tsx';
import { RaidsPage } from './pages/RaidsPage.tsx';
import { RosterPage } from './pages/RosterPage.tsx';

/** Session expirée en cours de route : revenir à l'écran de connexion. */
function onError(error: Error) {
  if (error instanceof RequestError && error.status === 401) {
    queryClient.setQueryData(meQuery.queryKey, null);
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
    children: [
      { path: '/', element: <RaidsPage /> },
      { path: '/raids/nouveau', element: <NewRaidPage /> },
      { path: '/raids/:id', element: <RaidPage /> },
      { path: '/raids/:id/modifier', element: <EditRaidPage /> },
      { path: '/raids/:id/groupes', element: <RosterPage /> },
      { path: '/personnages', element: <CharactersPage /> },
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

const root = document.getElementById('root');
if (!root) throw new Error('#root introuvable');
createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
