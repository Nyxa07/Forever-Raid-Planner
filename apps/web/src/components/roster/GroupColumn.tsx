import type { Signup } from '@frp/shared';
import { inviteList } from '../../lib/roster.ts';
import { ConfirmButton } from '../ConfirmButton.tsx';
import { CopyButton } from '../CopyButton.tsx';
import { GroupName } from './GroupName.tsx';
import { RosterColumn } from './RosterColumn.tsx';

export function GroupColumn({
  index,
  name,
  members,
  groupSize,
  onPlace,
  onRename,
  onRemove,
}: {
  index: number;
  name: string;
  members: Signup[];
  groupSize: number;
  onPlace: (signup: Signup, next: Element | null) => void;
  onRename: (name: string) => void;
  onRemove: () => void;
}) {
  const excess = members.length - groupSize;
  return (
    <RosterColumn
      place={index}
      title={<GroupName name={name} onRename={onRename} />}
      members={members}
      empty="Glisse un joueur ici, ou utilise « Placer dans… »."
      onPlace={onPlace}
      summary={
        <>
          {members.length} / {groupSize} places
          {excess > 0 && <strong className="text-danger"> · {excess} de trop</strong>}
        </>
      }
      actions={
        <>
          <CopyButton label="Copier les noms" text={inviteList(members)} />
          <ConfirmButton
            label="Supprimer"
            question={`Supprimer « ${name} » ? Ses joueurs reviendront dans « À placer ».`}
            confirmLabel="Oui, supprimer"
            onConfirm={onRemove}
          />
        </>
      }
    />
  );
}
