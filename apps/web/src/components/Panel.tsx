import { type ReactNode, useEffect, useEffectEvent, useId, useLayoutEffect, useRef } from 'react';
import { useMediaQuery } from '../lib/useMediaQuery.ts';
import { Button } from './ui.tsx';

/** Les 28rem du panneau, et de quoi laisser à la page la largeur d'une tablette, 48rem. */
const FITS_BESIDE_PAGE = '(min-width: 76rem)';

/** La page se resserre ou s'élargit pendant `change` : la ligne ouverte garde sa place à l'écran. */
function holdOpenRow(change: () => void) {
  const row = document.querySelector('[aria-current="true"]');
  const topOf = () => row?.getBoundingClientRect().top ?? 0;
  const before = topOf();
  change();
  window.scrollBy({ top: topOf() - before, behavior: 'instant' });
}

/**
 * Panneau à droite de l'écran, ouvert dès son affichage, pour lire un détail sans quitter sa liste, où
 * `aria-current` marque la ligne ouverte. La page se resserre à côté (voir `Layout`) et reste
 * utilisable ; sans la place, il la recouvre et la bloque.
 */
export function Panel({
  subject,
  title,
  onClose,
  children,
}: {
  /** Identifiant de ce qu'il montre : en changer le rouvre depuis le début. */
  subject: number;
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const isDocked = useMediaQuery(FITS_BESIDE_PAGE);

  const close = () => holdOpenRow(() => ref.current?.close());

  // biome-ignore lint/correctness/useExhaustiveDependencies: le rouvrir pour un autre sujet y ramène le focus
  useLayoutEffect(() => {
    holdOpenRow(() => {
      const panel = ref.current;
      panel?.close();
      if (isDocked) panel?.show();
      else panel?.showModal();
    });
  }, [isDocked, subject]);

  // Le navigateur ne ferme avec Échap que ce qui bloque la page.
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    const isTyping =
      event.target instanceof Element && event.target.matches('input, textarea, select');
    if (!isTyping) close();
  });
  useEffect(() => {
    if (!isDocked) return;
    // Sur `window`, pour passer après ce qui, dans le panneau, se ferme aussi avec Échap.
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isDocked]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      data-docked={isDocked || undefined}
      // L'événement arrive après coup : le panneau a pu se rouvrir entre-temps.
      onClose={() => ref.current?.open || onClose()}
      className="fixed inset-y-0 right-0 left-auto z-30 h-dvh max-h-none w-full max-w-md flex-col border-line bg-surface text-text backdrop:bg-black/60 open:flex sm:border-l"
    >
      <div className="flex items-start justify-between gap-3 border-b border-line p-4 sm:px-5">
        <h2 id={titleId} className="min-w-0 self-center text-lg font-semibold wrap-anywhere">
          {title}
        </h2>
        <Button variant="secondary" className="shrink-0" onClick={close}>
          Fermer
        </Button>
      </div>
      <div
        key={subject}
        className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:px-5"
      >
        {children}
      </div>
    </dialog>
  );
}
