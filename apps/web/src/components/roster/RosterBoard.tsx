import {
  DndContext,
  type DragEndEvent,
  DragOverlay,
  MouseSensor,
  pointerWithin,
  TouchSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import type { RaidDetail, Roster, Signup } from '@frp/shared';
import { useState } from 'react';
import {
  membersOf,
  movePlayer,
  type Place,
  removeGroup,
  renameGroup,
  unplacedSignups,
} from '../../lib/roster.ts';
import { SignupLabel } from '../raid/SignupLabel.tsx';
import { GroupColumn } from './GroupColumn.tsx';
import { PlaceDialog } from './PlaceDialog.tsx';
import { cardId } from './PlayerCard.tsx';
import { RosterColumn } from './RosterColumn.tsx';

/** Le glisser-déposer est réservé au pointeur ; clavier et lecteurs d'écran ont « Placer dans… ». */
const SILENT = {
  screenReaderInstructions: { draggable: '' },
  announcements: {
    onDragStart: () => undefined,
    onDragOver: () => undefined,
    onDragEnd: () => undefined,
    onDragCancel: () => undefined,
  },
};

/** Joueur pour qui la fenêtre « Placer dans… » est ouverte. */
interface Placing {
  signup: Signup;
  /** Carte voisine, où reprendre au clavier après un déplacement. */
  next: Element | null;
  moved: boolean;
}

export function RosterBoard({
  raid,
  roster,
  onChange,
}: {
  raid: RaidDetail;
  roster: Roster;
  onChange: (roster: Roster) => void;
}) {
  const [dragged, setDragged] = useState<Signup | null>(null);
  const [placing, setPlacing] = useState<Placing | null>(null);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // Appui long : un simple glissement du doigt doit continuer à faire défiler la page.
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
  );

  const move = (signupId: number, to: Place) => onChange(movePlayer(roster, signupId, to));
  const onPlace = (signup: Signup, next: Element | null) =>
    setPlacing({ signup, next, moved: false });

  function drop({ active, over }: DragEndEvent) {
    setDragged(null);
    const place = over?.data.current?.place as Place | undefined;
    if (place !== undefined) move(Number(active.id), place);
  }

  function choose({ signup, next }: Placing, place: Place) {
    move(signup.id, place);
    setPlacing({ signup, next, moved: true });
  }

  function closeDialog({ signup, next, moved }: Placing) {
    // Un joueur déplacé emporte son bouton : le focus passe au joueur voisin pour enchaîner.
    if (moved) {
      const target = next ?? document.getElementById(cardId(signup.id));
      if (target instanceof HTMLElement) target.focus({ preventScroll: true });
    }
    setPlacing(null);
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={pointerWithin}
      accessibility={SILENT}
      onDragStart={({ active }) =>
        setDragged(raid.signups.find((signup) => signup.id === active.id) ?? null)
      }
      onDragEnd={drop}
      onDragCancel={() => setDragged(null)}
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <RosterColumn
          place="unplaced"
          title={<h2 className="font-semibold">À placer</h2>}
          members={unplacedSignups(roster, raid.signups)}
          empty="Tous les joueurs disponibles sont placés."
          onPlace={onPlace}
        />
        {roster.groups.map((group, index) => (
          <GroupColumn
            // biome-ignore lint/suspicious/noArrayIndexKey: un groupe n'a pas d'autre identité
            key={index}
            index={index}
            name={group.name}
            members={membersOf(raid.signups, group.signupIds)}
            groupSize={raid.groupSize}
            onPlace={onPlace}
            onRename={(name) => onChange(renameGroup(roster, index, name))}
            onRemove={() => onChange(removeGroup(roster, index))}
          />
        ))}
        <RosterColumn
          place="bench"
          title={<h2 className="font-semibold">Remplaçants</h2>}
          members={membersOf(raid.signups, roster.bench)}
          empty="Aucun remplaçant."
          onPlace={onPlace}
        />
      </div>
      <DragOverlay dropAnimation={null}>
        {dragged && (
          <div className="cursor-grabbing rounded-md border border-accent bg-raised px-3 py-2">
            <SignupLabel signup={dragged} showRole />
          </div>
        )}
      </DragOverlay>
      {placing && (
        <PlaceDialog
          signup={placing.signup}
          roster={roster}
          groupSize={raid.groupSize}
          onChoose={(place) => choose(placing, place)}
          onClose={() => closeDialog(placing)}
        />
      )}
    </DndContext>
  );
}
