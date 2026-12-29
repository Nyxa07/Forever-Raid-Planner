import type { ReactNode } from 'react';
import { Navigate, NavLink, useLocation, useParams } from 'react-router';

export interface Tab {
  /** Suite de l'adresse de la page ; vide pour le premier onglet, qui a la même. */
  path: string;
  label: string;
  content: ReactNode;
}

/**
 * Contenus d'une page, un à la fois, chacun à son adresse. La route de la page finit par `/:tab?`. Un
 * contenu seul s'affiche sans onglets ; l'adresse d'un onglet absent ramène au premier.
 */
export function Tabs({
  label,
  page,
  tabs,
}: {
  /** Ce que rangent les onglets, pour les lecteurs d'écran. */
  label: string;
  /** Adresse de la page, sans barre finale. */
  page: string;
  tabs: Tab[];
}) {
  const { tab = '' } = useParams();
  // Gardé en changeant d'adresse : `Layout` y lit les échecs de connexion.
  const { search } = useLocation();
  const current = tabs.find(({ path }) => path === tab);
  if (!current) return <Navigate to={{ pathname: page, search }} replace />;
  return (
    <>
      {tabs.length > 1 && (
        <nav aria-label={label} className="mb-5 flex flex-wrap gap-x-5 border-b border-line">
          {tabs.map(({ path, label }) => (
            <NavLink
              key={path}
              to={path ? `${page}/${path}` : page}
              end
              preventScrollReset
              className="-mb-px inline-flex min-h-10 items-center border-b-2 border-transparent text-sm font-medium text-muted hover:text-text aria-[current=page]:border-accent aria-[current=page]:text-accent"
            >
              {label}
            </NavLink>
          ))}
        </nav>
      )}
      {current.content}
    </>
  );
}
