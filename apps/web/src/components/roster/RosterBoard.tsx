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
  renameGroup,
  unplacedSignups,
} from '../../lib/roster.ts';
import { PlacedCount } from '../raid/GroupCounts.tsx';
import { SignupLine } from '../raid/SignupLabel.tsx';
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
  onEditing,
}: {
  raid: RaidDetail;
  roster: Roster;
  onChange: (roster: Roster) => void;
  /** Un nom de groupe est en cours de saisie. */
  onEditing: (editing: boolean) => void;
}) {
  const [dragged, setDragged] = useState<Signup | null>(null);
  const [placing, setPlacing] = useState<Placing | null>(null);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // Appui long : un simple glissement du doigt doit continuer à faire défiler la page.
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
  );

  const unplaced = unplacedSignups(roster, raid.signups);
  const bench = membersOf(raid.signups, roster.bench);
  const placed = membersOf(
    raid.signups,
    roster.groups.flatMap((group) => group.signupIds),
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
      <div className="grid items-start gap-4 lg:grid-cols-[17rem_1fr]">
        <RosterColumn
          place="unplaced"
          header={<ListTitle title="À placer" count={unplaced.length} />}
          members={unplaced}
          empty="Tous les joueurs disponibles sont placés."
          detailed
          // Sur grand écran, la liste reste sous la main à côté des groupes.
          className="lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto"
          onPlace={onPlace}
        />
        <div className="space-y-3">
          <PlacedCount members={placed} raidSize={raid.raidSize} />
          <div className="grid grid-cols-2 gap-2 sm:gap-3 md:grid-cols-4">
            {roster.groups.map((group, index) => (
              <GroupColumn
                // biome-ignore lint/suspicious/noArrayIndexKey: un groupe n'a pas d'autre identité
                key={index}
                index={index}
                name={group.name}
                members={membersOf(raid.signups, group.signupIds)}
                onPlace={onPlace}
                onRename={(name) => onChange(renameGroup(roster, index, name))}
                onEditing={onEditing}
              />
            ))}
          </div>
          <RosterColumn
            place="bench"
            header={<ListTitle title="Remplaçants" count={bench.length} />}
            members={bench}
            empty="Aucun remplaçant."
            listClassName="grid grid-cols-2 gap-1.5 md:grid-cols-4"
            onPlace={onPlace}
          />
        </div>
      </div>
      <DragOverlay dropAnimation={null}>
        {dragged && (
          <div className="cursor-grabbing rounded-md border border-accent bg-raised px-3 py-2">
            <SignupLine signup={dragged} />
          </div>
        )}
      </DragOverlay>
      {placing && (
        <PlaceDialog
          signup={placing.signup}
          roster={roster}
          onChoose={(place) => choose(placing, place)}
          onClose={() => closeDialog(placing)}
        />
      )}
    </DndContext>
  );
}

function ListTitle({ title, count }: { title: string; count: number }) {
  return (
    <div className="flex items-baseline justify-between gap-2 px-1">
      <h2 className="font-semibold">{title}</h2>
      <span className="text-xs text-muted">{count}</span>
    </div>
  );
}
