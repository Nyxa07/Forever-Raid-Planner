import { useDraggable } from '@dnd-kit/core';
import type { Signup } from '@frp/shared';
import { characterName, SignupLabel } from '../raid/SignupLabel.tsx';
import { Button } from '../ui.tsx';

export const cardId = (signupId: number) => `joueur-${signupId}`;

export function PlayerCard({
  signup,
  onPlace,
}: {
  signup: Signup;
  /** `next` : la carte voisine, où reprendre une fois celle-ci déplacée. */
  onPlace: (signup: Signup, next: Element | null) => void;
}) {
  const { listeners, setNodeRef, isDragging } = useDraggable({ id: signup.id });
  return (
    <li
      ref={setNodeRef}
      id={cardId(signup.id)}
      tabIndex={-1}
      className={`flex items-center gap-2 rounded-md border border-line bg-raised pr-2 ${isDragging ? 'opacity-40' : ''}`}
    >
      <div
        {...listeners}
        className="min-w-0 flex-1 cursor-grab touch-manipulation select-none py-2 pl-3"
      >
        <SignupLabel signup={signup} showRole />
      </div>
      <Button
        variant="secondary"
        className="shrink-0 px-2.5 text-xs"
        onClick={(e) => {
          const card = e.currentTarget.closest('li');
          onPlace(signup, card?.nextElementSibling ?? card?.previousElementSibling ?? null);
        }}
      >
        Placer dans…<span className="sr-only"> ({characterName(signup)})</span>
      </Button>
    </li>
  );
}
