import { ROLE_LABELS, type Signup } from '@frp/shared';
import { ClassName } from '../ui.tsx';
import { AttendanceBadge } from './AttendanceBadge.tsx';

export function characterName(signup: Signup): string {
  return signup.character?.fullName ?? 'Personnage inconnu';
}

export function CharacterName({ signup }: { signup: Signup }) {
  if (!signup.character) return <span className="text-muted italic">{characterName(signup)}</span>;
  return <ClassName classId={signup.character.classId}>{signup.character.fullName}</ClassName>;
}

/** Identité d'un inscrit : personnage, joueur, classe et niveau, et présence si elle est incertaine. */
export function SignupLabel({ signup, showRole }: { signup: Signup; showRole?: boolean }) {
  const { character, role, attendance, playerName, comment } = signup;
  const details = [
    showRole && ROLE_LABELS[role],
    playerName,
    character && `${character.className} ${character.level}`,
  ];
  return (
    <div className="min-w-0 wrap-anywhere">
      <p className="flex flex-wrap items-center gap-x-2">
        <CharacterName signup={signup} />
        {attendance !== 'present' && <AttendanceBadge attendance={attendance} />}
      </p>
      <p className="text-xs text-muted">{details.filter(Boolean).join(' · ')}</p>
      {comment && <p className="mt-0.5 text-xs italic">« {comment} »</p>}
    </div>
  );
}
