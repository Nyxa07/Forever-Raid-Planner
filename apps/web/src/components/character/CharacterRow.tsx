import type { ReactNode } from 'react';

/** Personnage d'une liste, dont un clic ouvre la fiche. */
export function CharacterRow({
  isOpen,
  compact,
  onOpen,
  children,
}: {
  isOpen: boolean;
  /** Resserre la ligne, pour une liste déjà dans une carte. */
  compact?: boolean;
  onOpen: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-current={isOpen}
      onClick={onOpen}
      className={`flex h-full w-full cursor-pointer items-center justify-between gap-3 rounded-lg border border-line bg-surface text-left hover:border-muted aria-[current=true]:border-accent ${compact ? 'px-2.5 py-1.5' : 'px-4 py-2.5'}`}
    >
      {children}
    </button>
  );
}
