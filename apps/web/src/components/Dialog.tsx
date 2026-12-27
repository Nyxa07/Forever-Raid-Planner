import { type ReactNode, useEffect, useId, useRef } from 'react';
import { Button } from './ui.tsx';

/** Fenêtre ouverte dès son affichage. Un bouton `submit` placé dedans la ferme. */
export function Dialog({
  title,
  onClose,
  children,
}: {
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md rounded-lg border border-line bg-surface p-4 text-text backdrop:bg-black/60 sm:p-5"
    >
      <form method="dialog" className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <h2 id={titleId} className="min-w-0 text-lg font-semibold wrap-anywhere">
            {title}
          </h2>
          <Button type="submit" variant="secondary" className="shrink-0">
            Fermer
          </Button>
        </div>
        {children}
      </form>
    </dialog>
  );
}
