import type { RaidDetail } from '@frp/shared';
import { type FormEvent, useState } from 'react';
import { raidApi, useRaidMutation } from '../../lib/raids.ts';
import { ConfirmButton } from '../ConfirmButton.tsx';
import { Field, inputClass } from '../form.tsx';
import { Button, Card, Notice } from '../ui.tsx';
import { characterName } from './SignupLabel.tsx';

export function Managers({ raid, myUserId }: { raid: RaidDetail; myUserId?: number }) {
  const add = useRaidMutation((userId: number) => raidApi.addManager(raid.id, userId));
  const remove = useRaidMutation((userId: number) => raidApi.removeManager(raid.id, userId));
  const takeOver = useRaidMutation(() => raidApi.takeOver(raid.id));
  const actions = [add, remove, takeOver];
  const pending = actions.some((action) => action.isPending);
  const error = actions.find((action) => action.error)?.error;
  const owner = raid.managers.find((manager) => manager.isOwner)?.name;

  function run(action: () => void) {
    // Oublier l'erreur de l'action précédente, quelle qu'elle soit.
    for (const { reset } of actions) reset();
    action();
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
              <Button
                variant="secondary"
                disabled={pending}
                onClick={() => run(() => remove.mutate(userId))}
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
          pending={pending}
          onAdd={(userId) => run(() => add.mutate(userId))}
        />
      )}
      {raid.canTakeOver && (
        <div className="flex flex-wrap gap-3">
          <ConfirmButton
            variant="secondary"
            label="Devenir propriétaire du raid"
            question={`Devenir propriétaire de ce raid ? Tu pourras le gérer et choisir ses gestionnaires. ${owner} en restera gestionnaire, mais tu pourras l'en retirer.`}
            confirmLabel="Oui, devenir propriétaire"
            disabled={pending}
            onConfirm={() => run(takeOver.mutate)}
          />
        </div>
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
