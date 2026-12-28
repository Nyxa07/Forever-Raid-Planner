import type { Me } from '@frp/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  Link,
  NavLink,
  Outlet,
  ScrollRestoration,
  useLocation,
  useSearchParams,
} from 'react-router';
import { api, loginUrl } from '../lib/api.ts';
import { sessionQuery } from '../lib/session.ts';
import { Button, buttonClass, Card, Notice } from './ui.tsx';

export function Layout() {
  const session = useQuery(sessionQuery);
  const me = session.data?.me ?? null;
  return (
    // Un panneau ancré à droite prend d'abord sur la marge, puis resserre la page.
    <div className="mx-auto flex min-h-dvh max-w-6xl flex-col px-4 has-[[data-docked][open]]:mr-[max(28rem,(100%-72rem)/2)]">
      <Header me={me} />
      <main className="flex-1 py-6">
        <LoginNotices />
        {session.isPending && <p className="text-muted">Chargement…</p>}
        {session.isError && !me && <Notice tone="error">{session.error.message}</Notice>}
        {session.data && !me && <Welcome />}
        {me && <Outlet />}
      </main>
      {session.data?.expired && <SessionExpired />}
      <footer className="border-t border-line py-4 text-xs text-muted">
        Données de jeu fournies par Blizzard Entertainment et complétées par{' '}
        <a
          href="https://wowsims.com/forever/"
          target="_blank"
          rel="noopener"
          className="underline hover:text-text"
        >
          WoWSims
        </a>
        . Projet de fans, non affilié à Blizzard.
      </footer>
      <ScrollRestoration />
    </div>
  );
}

/** Reste en bas de l'écran, près du bouton dont l'envoi vient d'être refusé. */
function SessionExpired() {
  const { pathname } = useLocation();
  return (
    <div
      role="alert"
      className="sticky bottom-0 z-20 flex flex-wrap items-center justify-between gap-3 border-t border-accent bg-raised p-3 text-sm"
    >
      <p>
        Ta session a expiré. Reconnecte-toi dans un nouvel onglet, puis reviens ici : ta saisie est
        gardée.
      </p>
      <a href={loginUrl(pathname)} target="_blank" rel="noopener" className={buttonClass()}>
        Se reconnecter
      </a>
    </div>
  );
}

function Header({ me }: { me: Me | null }) {
  const logout = useMutation({
    mutationFn: () => api('/auth/logout', 'POST'),
    // Recharger la page efface aussi toutes les données gardées en mémoire.
    onSuccess: () => window.location.assign('/'),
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
          <nav className="order-last flex w-full gap-5 sm:order-none sm:w-auto">
            <NavLink to="/" end className={link}>
              Raids
            </NavLink>
            <NavLink to="/guilde" className={link}>
              Guilde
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
          {logout.isError && (
            <p role="alert" className="w-full text-right text-sm text-danger">
              Déconnexion impossible : {logout.error.message}
            </p>
          )}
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
