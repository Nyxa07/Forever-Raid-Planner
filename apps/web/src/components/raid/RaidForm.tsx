import {
  fromParisInput,
  INSTANCE_IDS,
  INSTANCES,
  type InstanceId,
  LIMITS,
  type RaidInput,
  toParisInput,
} from '@frp/shared';
import { type FormEvent, useState } from 'react';
import { Link } from 'react-router';
import { Field, inputClass } from '../form.tsx';
import { Button, buttonClass, Card, Notice } from '../ui.tsx';

const defaultTitle = (instance: InstanceId) =>
  instance === 'other' ? '' : INSTANCES[instance].name;

/** Les valeurs de départ ne sont lues qu'à l'ouverture : un rechargement n'écrase pas la saisie. */
function useRaidFields(initial?: RaidInput) {
  const instance = initial?.instance ?? INSTANCE_IDS[0];
  const [fields, setFields] = useState({
    title: initial?.title ?? defaultTitle(instance),
    instance,
    startsAt: initial ? toParisInput(initial.startsAt) : '',
    groupSize: String(initial?.groupSize ?? INSTANCES[instance].groupSize),
    description: initial?.description ?? '',
  });
  const set = (changes: Partial<typeof fields>) => setFields({ ...fields, ...changes });

  function chooseInstance(next: InstanceId) {
    const titleUntouched = fields.title === defaultTitle(fields.instance);
    set({
      instance: next,
      groupSize: String(INSTANCES[next].groupSize),
      ...(titleUntouched && { title: defaultTitle(next) }),
    });
  }

  return { fields, set, chooseInstance };
}

export function RaidForm({
  initial,
  submitLabel,
  cancelTo,
  pending,
  error,
  onSubmit,
}: {
  initial?: RaidInput;
  submitLabel: string;
  cancelTo: string;
  pending: boolean;
  error: Error | null;
  onSubmit: (input: RaidInput) => void;
}) {
  const { fields, set, chooseInstance } = useRaidFields(initial);

  function submit(event: FormEvent) {
    event.preventDefault();
    onSubmit({
      ...fields,
      title: fields.title.trim(),
      description: fields.description.trim(),
      groupSize: Number(fields.groupSize),
      startsAt: fromParisInput(fields.startsAt),
    });
  }

  return (
    <Card className="max-w-xl">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Instance">
          <select
            className={inputClass}
            value={fields.instance}
            onChange={(e) => chooseInstance(e.target.value as InstanceId)}
          >
            {INSTANCE_IDS.map((id) => (
              <option key={id} value={id}>
                {INSTANCES[id].name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Titre">
          <input
            className={inputClass}
            required
            maxLength={LIMITS.title}
            value={fields.title}
            onChange={(e) => set({ title: e.target.value })}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Date et heure (heure de Paris)">
            <input
              type="datetime-local"
              className={inputClass}
              required
              // Sans borne, le champ accepte une année à six chiffres, que `Date` refuse.
              max="2099-12-31T23:59"
              value={fields.startsAt}
              onChange={(e) => set({ startsAt: e.target.value })}
            />
          </Field>
          <Field label="Places par groupe">
            <input
              type="number"
              className={inputClass}
              required
              min={LIMITS.groupSize.min}
              max={LIMITS.groupSize.max}
              value={fields.groupSize}
              onChange={(e) => set({ groupSize: e.target.value })}
            />
          </Field>
        </div>
        <Field label="Description (facultatif)">
          <textarea
            className={`${inputClass} py-2`}
            rows={4}
            maxLength={LIMITS.description}
            value={fields.description}
            onChange={(e) => set({ description: e.target.value })}
          />
        </Field>
        {error && <Notice tone="error">{error.message}</Notice>}
        <div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={pending}>
            {pending ? 'Enregistrement…' : submitLabel}
          </Button>
          <Link to={cancelTo} className={buttonClass('secondary')}>
            Annuler
          </Link>
        </div>
      </form>
    </Card>
  );
}
