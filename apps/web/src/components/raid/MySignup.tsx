import { type RaidDetail, type Signup, specName } from '@frp/shared';
import { useState } from 'react';
import { raidApi, useRaidMutation } from '../../lib/raids.ts';
import { ConfirmButton } from '../ConfirmButton.tsx';
import { Button, Card, Notice } from '../ui.tsx';
import { AttendanceBadge } from './AttendanceBadge.tsx';
import { RoleLabel } from './RoleIcon.tsx';
import { SignupForm } from './SignupForm.tsx';
import { CharacterName } from './SignupLabel.tsx';

function closedReason(raid: RaidDetail): string {
  if (raid.status === 'cancelled') return 'Ce raid est annulé.';
  if (raid.status === 'closed') return 'Les inscriptions sont closes.';
  return 'Le raid a commencé : les inscriptions sont fermées.';
}

export function MySignup({ raid, mine }: { raid: RaidDetail; mine: Signup | null }) {
  const [editing, setEditing] = useState(false);
  const close = () => setEditing(false);
  return (
    <Card className="space-y-4">
      <h2 className="text-lg font-semibold">{mine ? 'Mon inscription' : "M'inscrire"}</h2>
      {!raid.signupsOpen && <Notice>{closedReason(raid)}</Notice>}
      {raid.signupsOpen && (!mine || editing) ? (
        <SignupForm
          raidId={raid.id}
          mine={mine}
          onSaved={close}
          onCancel={mine ? close : undefined}
        />
      ) : (
        mine && <Summary raid={raid} mine={mine} onEdit={() => setEditing(true)} />
      )}
    </Card>
  );
}

function Summary({ raid, mine, onEdit }: { raid: RaidDetail; mine: Signup; onEdit: () => void }) {
  const withdraw = useRaidMutation(() => raidApi.withdraw(raid.id));
  return (
    <>
      <div className="space-y-1">
        <p className="flex flex-wrap items-center gap-2">
          <CharacterName signup={mine} />
          <RoleLabel role={mine.role} />
          {mine.spec && <span className="text-muted">{specName(mine.spec)}</span>}
          <AttendanceBadge attendance={mine.attendance} />
        </p>
        {mine.comment && <p className="text-sm italic wrap-anywhere">« {mine.comment} »</p>}
      </div>
      {raid.signupsOpen && (
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" onClick={onEdit}>
            Modifier
          </Button>
          <ConfirmButton
            label="Se retirer"
            question="Te retirer de ce raid ? Si tu es déjà placé dans un groupe, ta place sera libérée."
            confirmLabel="Oui, me retirer"
            disabled={withdraw.isPending}
            onConfirm={() => withdraw.mutate()}
          />
        </div>
      )}
      {withdraw.isError && <Notice tone="error">{withdraw.error.message}</Notice>}
    </>
  );
}
