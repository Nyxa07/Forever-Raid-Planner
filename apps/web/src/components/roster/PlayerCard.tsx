import { useDraggable } from '@dnd-kit/core';
import type { Signup } from '@frp/shared';
import { SignupLabel, SignupLine } from '../raid/SignupLabel.tsx';

export const cardId = (signupId: number) => `joueur-${signupId}`;

/** Joueur à glisser dans un groupe ; un clic, ou Entrée, ouvre le choix de sa place. */
export function PlayerCard({
  signup,
  detailed,
  onPlace,
}: {
  signup: Signup;
  detailed?: boolean;
  /** `next` : la carte voisine, où reprendre une fois celle-ci déplacée. */
  onPlace: (signup: Signup, next: Element | null) => void;
}) {
  const { listeners, setNodeRef, isDragging } = useDraggable({ id: signup.id });
  return (
    <li>
      <button
        {...listeners}
        ref={setNodeRef}
        id={cardId(signup.id)}
        type="button"
        aria-haspopup="dialog"
        className={`w-full cursor-grab touch-manipulation select-none rounded-md border border-line bg-raised px-2 py-1.5 text-left hover:border-muted ${isDragging ? 'opacity-40' : ''}`}
        onClick={(e) => {
          const item = e.currentTarget.closest('li');
          const neighbour = item?.nextElementSibling ?? item?.previousElementSibling;
          onPlace(signup, neighbour?.querySelector('button') ?? null);
        }}
      >
        <span className="sr-only">Placer </span>
        {detailed ? <SignupLabel signup={signup} showRole /> : <SignupLine signup={signup} />}
      </button>
    </li>
  );
}
