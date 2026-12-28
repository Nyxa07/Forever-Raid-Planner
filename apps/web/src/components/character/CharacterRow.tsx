import type { ReactNode } from 'react';

/** Personnage d'une liste, dont un clic ouvre la fiche. */
export function CharacterRow({
  isOpen,
  onOpen,
  children,
}: {
  isOpen: boolean;
  onOpen: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-current={isOpen}
      onClick={onOpen}
      className="flex h-full w-full cursor-pointer items-center justify-between gap-3 rounded-lg border border-line bg-surface px-4 py-2.5 text-left hover:border-muted aria-[current=true]:border-accent"
    >
      {children}
    </button>
  );
}
