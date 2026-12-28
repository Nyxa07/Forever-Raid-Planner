import {
  ATTENDANCE_LABELS,
  type Character,
  LIMITS,
  ROLES,
  type Role,
  type Signup,
  type SignupInput,
} from '@frp/shared';
import { useQuery } from '@tanstack/react-query';
import { type FormEvent, type ReactNode, useState } from 'react';
import { useLocation } from 'react-router';
import { loginUrl } from '../../lib/api.ts';
import { charactersQuery } from '../../lib/characters.ts';
import { raidApi, useRaidMutation } from '../../lib/raids.ts';
import { ChoiceGroup, Field, inputClass } from '../form.tsx';
import { Button, buttonClass, LoadState, Notice } from '../ui.tsx';
import { RoleLabel } from './RoleIcon.tsx';

const ROLE_OPTIONS = Object.fromEntries(
  ROLES.map((role) => [role, <RoleLabel key={role} role={role} />]),
) as Record<Role, ReactNode>;

interface Props {
  raidId: string;
  /** Inscription à modifier, ou null pour une première inscription. */
  mine: Signup | null;
  onSaved: () => void;
  onCancel?: () => void;
}

export function SignupForm(props: Props) {
  const { pathname } = useLocation();
  const query = useQuery(charactersQuery);
  if (!query.data) return <LoadState query={query} />;

  const [highest, ...others] = query.data.toSorted((a, b) => b.level - a.level);
  if (!highest) {
    return (
      <>
        <p>
          Aucun personnage WoW Forever sur ton compte. Déconnecte ton personnage en jeu, puis
          actualise.
        </p>
        <div className="flex flex-wrap gap-3">
          <a href={loginUrl(pathname)} className={buttonClass()}>
            Actualiser depuis Battle.net
          </a>
          {props.onCancel && (
            <Button variant="secondary" onClick={props.onCancel}>
              Annuler
            </Button>
          )}
        </div>
      </>
    );
  }
  return <SignupFields {...props} characters={[highest, ...others]} />;
}

function SignupFields({
  raidId,
  mine,
  onSaved,
  onCancel,
  characters,
}: Props & { characters: [Character, ...Character[]] }) {
  const [characterId, setCharacterId] = useState(
    () => (characters.find((c) => c.id === mine?.character?.id) ?? characters[0]).id,
  );
  // Pas de rôle par défaut : un clic de plus vaut mieux qu'un soigneur inscrit en DPS.
  const [role, setRole] = useState<Role | null>(mine?.role ?? null);
  const [attendance, setAttendance] = useState(mine?.attendance ?? 'present');
  const [comment, setComment] = useState(mine?.comment ?? '');
  const save = useRaidMutation((input: SignupInput) => raidApi.signUp(raidId, input));

  function submit(event: FormEvent) {
    event.preventDefault();
    if (role) save.mutate({ characterId, role, attendance, comment }, { onSuccess: onSaved });
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Personnage">
        <select
          className={inputClass}
          value={characterId}
          onChange={(e) => setCharacterId(Number(e.target.value))}
        >
          {characters.map((c) => (
            <option key={c.id} value={c.id}>
              {c.fullName} · {c.className} {c.level}
            </option>
          ))}
        </select>
      </Field>
      <ChoiceGroup legend="Rôle" options={ROLE_OPTIONS} value={role} onChange={setRole} />
      <ChoiceGroup
        legend="Présence"
        options={ATTENDANCE_LABELS}
        value={attendance}
        onChange={setAttendance}
      />
      <Field label="Commentaire (facultatif)">
        <input
          className={inputClass}
          maxLength={LIMITS.comment}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
        />
      </Field>
      {save.isError && <Notice tone="error">{save.error.message}</Notice>}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? 'Enregistrement…' : mine ? 'Enregistrer' : "M'inscrire"}
        </Button>
        {onCancel && (
          <Button variant="secondary" onClick={onCancel}>
            Annuler
          </Button>
        )}
      </div>
    </form>
  );
}
