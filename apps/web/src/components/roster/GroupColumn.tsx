import type { Signup } from '@frp/shared';
import { GroupCount } from '../raid/GroupCounts.tsx';
import { GroupName } from './GroupName.tsx';
import { RosterColumn } from './RosterColumn.tsx';

export function GroupColumn({
  index,
  name,
  members,
  onPlace,
  onRename,
  onEditing,
}: {
  index: number;
  name: string;
  members: Signup[];
  onPlace: (signup: Signup, next: Element | null) => void;
  onRename: (name: string) => void;
  onEditing: (editing: boolean) => void;
}) {
  return (
    <RosterColumn
      place={index}
      header={
        <div className="flex items-center gap-2 pr-1">
          <GroupName name={name} onRename={onRename} onEditing={onEditing} />
          <GroupCount count={members.length} />
        </div>
      }
      members={members}
      empty="Glisse un joueur ici."
      // La hauteur de cinq joueurs : la grille ne bouge pas à mesure qu'on la remplit.
      className="min-h-58"
      onPlace={onPlace}
    />
  );
}
