import { type MouseEvent, useEffect, useState } from 'react';
import { loginUrl } from '../lib/api.ts';
import { buttonClass } from './ui.tsx';

/**
 * Relit les personnages du joueur. Seule une connexion à Battle.net les donne : le navigateur quitte
 * donc la page, mais la laisse affichée jusqu'à la réponse, d'où cette attente sur le bouton.
 */
export function RefreshLink({ returnTo }: { returnTo: string }) {
  const [pending, setPending] = useState(false);

  // Le bouton « Précédent » peut rendre la page telle que quittée, attente comprise.
  useEffect(() => {
    const reset = () => setPending(false);
    window.addEventListener('pageshow', reset);
    return () => window.removeEventListener('pageshow', reset);
  }, []);

  function start(event: MouseEvent) {
    // Ouvert dans un autre onglet, le lien ne fait rien attendre ici.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    setPending(true);
  }

  // Toujours cliquable : rien ne signale à la page que le joueur a interrompu le chargement.
  return (
    <a
      href={loginUrl(returnTo)}
      onClick={start}
      aria-busy={pending}
      className={buttonClass('secondary')}
    >
      {pending && (
        <span
          aria-hidden="true"
          className="size-4 shrink-0 animate-spin rounded-full border-2 border-muted/40 border-t-accent"
        />
      )}
      <span aria-live="polite">{pending ? 'Actualisation…' : 'Actualiser depuis Battle.net'}</span>
    </a>
  );
}
