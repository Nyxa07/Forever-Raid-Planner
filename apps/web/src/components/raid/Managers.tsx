import type { RaidDetail } from '@frp/shared';
import { type FormEvent, useState } from 'react';
import { api } from '../../lib/api.ts';
import { useRaidMutation } from '../../lib/raids.ts';
import { Field, inputClass } from '../form.tsx';
import { Button, Card, Notice } from '../ui.tsx';
import { characterName } from './SignupLabel.tsx';

export function Managers({ raid, myUserId }: { raid: RaidDetail; myUserId?: number }) {
  const change = useRaidMutation(({ userId, method }: { userId: number; method: string }) =>
    api<RaidDetail>(`/raids/${raid.id}/managers/${userId}`, method),
  );
  return (
    <Card className="space-y-4">
      <h2 className="text-lg font-semibold">Gestionnaires</h2>
      <ul className="space-y-2">
        {raid.managers.map(({ userId, name, isOwner }) => (
          <li key={userId} className="flex min-h-10 flex-wrap items-center justify-between gap-2">
            <span className="wrap-anywhere">
              {name}
              {isOwner && <span className="text-sm text-muted"> · propriétaire</span>}
            </span>
            {!isOwner && (raid.isOwner || userId === myUserId) && (
              <Button
                variant="secondary"
                disabled={change.isPending}
                onClick={() => change.mutate({ userId, method: 'DELETE' })}
              >
                {userId === myUserId ? 'Ne plus gérer ce raid' : `Retirer ${name}`}
              </Button>
            )}
          </li>
        ))}
      </ul>
      {raid.isOwner && (
        <AddManager
          raid={raid}
          pending={change.isPending}
          onAdd={(userId) => change.mutate({ userId, method: 'PUT' })}
        />
      )}
      {change.isError && <Notice tone="error">{change.error.message}</Notice>}
    </Card>
  );
}

function AddManager({
  raid,
  pending,
  onAdd,
}: {
  raid: RaidDetail;
  pending: boolean;
  onAdd: (userId: number) => void;
}) {
  const [userId, setUserId] = useState('');
  const candidates = raid.signups.filter(
    (signup) => !raid.managers.some((manager) => manager.userId === signup.userId),
  );
  if (candidates.length === 0) {
    return (
      <p className="text-sm text-muted">
        Tu pourras nommer un gestionnaire parmi les joueurs inscrits.
      </p>
    );
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    onAdd(Number(userId));
    setUserId('');
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
      <div className="min-w-0 flex-1 basis-60">
        <Field label="Nommer un gestionnaire parmi les inscrits">
          <select
            className={inputClass}
            required
            value={userId}
            onChange={(e) => setUserId(e.target.value)}
          >
            <option value="">Choisir un joueur</option>
            {candidates.map((signup) => (
              <option key={signup.userId} value={signup.userId}>
                {signup.playerName} ({characterName(signup)})
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Button type="submit" variant="secondary" disabled={pending}>
        Nommer
      </Button>
    </form>
  );
}
