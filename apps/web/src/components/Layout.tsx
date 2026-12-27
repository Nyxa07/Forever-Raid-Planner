import type { Me } from '@frp/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, NavLink, Outlet, useLocation, useSearchParams } from 'react-router';
import { api, loginUrl, meQuery } from '../lib/api.ts';
import { Button, buttonClass, Card, Notice } from './ui.tsx';

export function Layout() {
  const me = useQuery(meQuery);
  return (
    <div className="mx-auto flex min-h-dvh max-w-5xl flex-col px-4">
      <Header me={me.data ?? null} />
      <main className="flex-1 py-6">
        <LoginNotices />
        {me.isPending && <p className="text-muted">Chargement…</p>}
        {me.isError && <Notice tone="error">{me.error.message}</Notice>}
        {me.data === null && <Welcome />}
        {me.data && <Outlet />}
      </main>
      <footer className="border-t border-line py-4 text-xs text-muted">
        Données de jeu fournies par Blizzard Entertainment. Projet de fans, non affilié à Blizzard.
      </footer>
    </div>
  );
}

function Header({ me }: { me: Me | null }) {
  const queryClient = useQueryClient();
  const logout = useMutation({
    mutationFn: () => api('/auth/logout', 'POST'),
    onSuccess: () => {
      queryClient.clear();
      queryClient.setQueryData(meQuery.queryKey, null);
    },
  });
  const link = ({ isActive }: { isActive: boolean }) =>
    `py-2 text-sm ${isActive ? 'text-accent' : 'text-muted hover:text-text'}`;

  return (
    <header className="flex flex-wrap items-center gap-x-6 gap-y-1 border-b border-line py-3">
      <Link to="/" className="font-semibold">
        Forever Raid Planner
      </Link>
      {me && (
        <>
          <nav className="flex gap-5">
            <NavLink to="/" end className={link}>
              Raids
            </NavLink>
            <NavLink to="/personnages" className={link}>
              Mes personnages
            </NavLink>
          </nav>
          <div className="ml-auto flex items-center gap-3 text-sm">
            <span className="text-muted">{me.displayName}</span>
            <Button variant="secondary" disabled={logout.isPending} onClick={() => logout.mutate()}>
              Se déconnecter
            </Button>
          </div>
        </>
      )}
    </header>
  );
}

const LOGIN_MESSAGES: Record<string, string> = {
  refusee: "Connexion annulée : l'accès à Battle.net n'a pas été autorisé.",
  echec: 'La connexion à Battle.net a échoué. Réessaie dans un instant.',
};

/** Messages passés par l'API dans l'adresse de retour de Battle.net. */
function LoginNotices() {
  const [params] = useSearchParams();
  const login = LOGIN_MESSAGES[params.get('connexion') ?? ''];
  if (!login && params.get('import') !== 'echec') return null;
  return (
    <div className="mb-5">
      <Notice tone="error">
        {login ?? "Tes personnages n'ont pas pu être actualisés : Battle.net ne répond pas."}
      </Notice>
    </div>
  );
}

function Welcome() {
  const { pathname } = useLocation();
  return (
    <Card className="mx-auto mt-10 max-w-md text-center">
      <h1 className="mb-2 text-xl font-semibold">Organise tes raids sur WoW Forever</h1>
      <p className="mb-5 text-sm text-muted">
        Connecte-toi pour choisir ton personnage et t'inscrire. Rien à installer.
      </p>
      <a href={loginUrl(pathname)} className={buttonClass()}>
        Se connecter avec Battle.net
      </a>
    </Card>
  );
}
