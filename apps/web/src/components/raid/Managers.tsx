import type { RaidDetail } from '@frp/shared';
import { type FormEvent, useState } from 'react';
import { raidApi, useRaidMutation } from '../../lib/raids.ts';
import { Field, inputClass } from '../form.tsx';
import { Button, Card, Notice } from '../ui.tsx';
import { characterName } from './SignupLabel.tsx';

export function Managers({ raid, myUserId }: { raid: RaidDetail; myUserId?: number }) {
  const add = useRaidMutation((userId: number) => raidApi.addManager(raid.id, userId));
  const remove = useRaidMutation((userId: number) => raidApi.removeManager(raid.id, userId));
  const pending = add.isPending || remove.isPending;
  const error = add.error ?? remove.error;

  function change(action: Pick<typeof add | typeof remove, 'mutate'>, userId: number) {
    // Oublier l'erreur de l'action précédente, quelle qu'elle soit.
    add.reset();
    remove.reset();
    action.mutate(userId);
  }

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
              <Button variant="secondary" disabled={pending} onClick={() => change(remove, userId)}>
                {userId === myUserId ? 'Ne plus gérer ce raid' : `Retirer ${name}`}
              </Button>
            )}
          </li>
        ))}
      </ul>
      {raid.isOwner && (
        <AddManager raid={raid} pending={pending} onAdd={(userId) => change(add, userId)} />
      )}
      {error && <Notice tone="error">{error.message}</Notice>}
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
