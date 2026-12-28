import {
  fromParisInput,
  GROUP_SIZE,
  type Guild,
  groupCount,
  INSTANCE_IDS,
  INSTANCES,
  type InstanceId,
  instanceName,
  LIMITS,
  type RaidInput,
  toParisInput,
} from '@frp/shared';
import { type FormEvent, useState } from 'react';
import { Link } from 'react-router';
import type { raidGuildsOf } from '../../lib/guilds.ts';
import { Field, inputClass } from '../form.tsx';
import { Button, buttonClass, Card, Notice } from '../ui.tsx';

const defaultTitle = (instance: InstanceId) => (instance === 'other' ? '' : instanceName(instance));

/** Les valeurs de départ ne sont lues qu'à l'ouverture : un rechargement n'écrase pas la saisie. */
function useRaidFields(guilds: Guild[], initial?: RaidInput) {
  const instance = initial?.instance ?? INSTANCE_IDS[0];
  const [fields, setFields] = useState({
    title: initial?.title ?? defaultTitle(instance),
    instance,
    startsAt: initial ? toParisInput(initial.startsAt) : '',
    raidSize: String(initial?.raidSize ?? INSTANCES[instance].raidSize),
    description: initial?.description ?? '',
    guildId: initial ? initial.guildId : (guilds[0]?.id ?? null),
  });
  const set = (changes: Partial<typeof fields>) => setFields({ ...fields, ...changes });

  function chooseInstance(next: InstanceId) {
    const titleUntouched = fields.title === defaultTitle(fields.instance);
    set({
      instance: next,
      raidSize: String(INSTANCES[next].raidSize),
      ...(titleUntouched && { title: defaultTitle(next) }),
    });
  }

  return { fields, set, chooseInstance };
}

export function RaidForm({
  guilds,
  guildLocked = false,
  initial,
  submitLabel,
  cancelTo,
  pending,
  error,
  onSubmit,
}: {
  /** La première guilde proposée est choisie d'office pour un nouveau raid. */
  guilds: ReturnType<typeof raidGuildsOf>;
  /** Vrai pour un gestionnaire : seul le propriétaire change la guilde du raid. */
  guildLocked?: boolean;
  initial?: RaidInput;
  submitLabel: string;
  cancelTo: string;
  pending: boolean;
  error: Error | null;
  onSubmit: (input: RaidInput) => void;
}) {
  const { offered, refused } = guilds;
  const { fields, set, chooseInstance } = useRaidFields(offered, initial);

  const groups = groupCount(Number(fields.raidSize));

  function submit(event: FormEvent) {
    event.preventDefault();
    onSubmit({
      ...fields,
      title: fields.title.trim(),
      description: fields.description.trim(),
      raidSize: Number(fields.raidSize),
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
            pattern=".*\S.*"
            title="Autre chose que des espaces"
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
              // Sans bornes, le champ accepte une année à six chiffres, ou « 27 » pour 2027, que
              // `Date` refuse. Un raid déjà passé doit rester modifiable.
              min="2020-01-01T00:00"
              max="2099-12-31T23:59"
              value={fields.startsAt}
              onChange={(e) => set({ startsAt: e.target.value })}
            />
          </Field>
          <div className="space-y-1.5">
            <Field label="Places du raid">
              <input
                type="number"
                className={inputClass}
                required
                min={LIMITS.raidSize.min}
                max={LIMITS.raidSize.max}
                step={GROUP_SIZE}
                value={fields.raidSize}
                onChange={(e) => set({ raidSize: e.target.value })}
              />
            </Field>
            <p className="text-sm text-muted">
              Soit {groups} {groups > 1 ? 'groupes' : 'groupe'} de {GROUP_SIZE}.
              {initial &&
                groups < groupCount(initial.raidSize) &&
                ' Les joueurs des derniers groupes seront à replacer.'}
            </p>
          </div>
        </div>
        <div className="space-y-1.5">
          <Field label="Qui peut voir ce raid ?">
            <select
              className={inputClass}
              disabled={guildLocked}
              value={fields.guildId ?? ''}
              onChange={(e) => set({ guildId: e.target.value ? Number(e.target.value) : null })}
            >
              {offered.map((guild) => (
                <option key={guild.id} value={guild.id}>
                  La guilde « {guild.name} »
                </option>
              ))}
              <option value="">Toute personne ayant le lien</option>
            </select>
          </Field>
          <p className="text-sm text-muted">
            {guildLocked
              ? 'Seul le propriétaire du raid peut changer ce choix.'
              : offered.length + refused.length > 0
                ? "Un raid de guilde apparaît sur l'accueil de ses membres, même sans le lien."
                : "Pour le réserver à ta guilde, actualise d'abord tes personnages."}
          </p>
          {!guildLocked && refused.length > 0 && (
            <p className="text-sm text-muted">
              Ton rang ne te permet pas de créer un raid pour{' '}
              {refused.map(({ name }) => `« ${name} »`).join(', ')}. S'il vient de changer,
              actualise tes personnages.
            </p>
          )}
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
