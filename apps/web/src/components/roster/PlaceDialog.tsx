import type { Roster, Signup } from '@frp/shared';
import { useState } from 'react';
import { type Place, placeOf } from '../../lib/roster.ts';
import { Dialog } from '../Dialog.tsx';
import { characterName } from '../raid/SignupLabel.tsx';
import { Button } from '../ui.tsx';

export function PlaceDialog({
  signup,
  roster,
  groupSize,
  onChoose,
  onClose,
}: {
  signup: Signup;
  roster: Roster;
  groupSize: number;
  onChoose: (place: Place) => void;
  onClose: () => void;
}) {
  // Place à l'ouverture : suivre `roster` désactiverait le bouton cliqué avant qu'il ferme la fenêtre.
  const [current] = useState(() => placeOf(roster, signup.id));
  const places: { place: Place; label: string; detail?: string }[] = [
    ...roster.groups.map((group, index) => ({
      place: index,
      label: group.name,
      detail: `${group.signupIds.length} / ${groupSize}`,
    })),
    { place: 'bench', label: 'Remplaçants' },
    { place: 'unplaced', label: 'À placer' },
  ];
  return (
    <Dialog title={`Placer ${characterName(signup)} dans…`} onClose={onClose}>
      <ul className="space-y-2">
        {places.map(({ place, label, detail }) => (
          <li key={place}>
            <Button
              type="submit"
              variant="secondary"
              className="w-full justify-between!"
              disabled={place === current}
              onClick={() => onChoose(place)}
            >
              <span className="min-w-0 wrap-anywhere">{label}</span>
              <span className="shrink-0 text-muted">
                {place === current ? 'place actuelle' : detail}
              </span>
            </Button>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
