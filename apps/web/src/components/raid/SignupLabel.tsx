import { ATTENDANCE_LABELS, type Signup, specName } from '@frp/shared';
import { ClassName } from '../ui.tsx';
import { AttendanceBadge } from './AttendanceBadge.tsx';
import { RoleIcon } from './RoleIcon.tsx';

export function characterName(signup: Signup): string {
  return signup.character?.fullName ?? 'Personnage inconnu';
}

export function CharacterName({ signup }: { signup: Signup }) {
  if (!signup.character) return <span className="text-muted italic">{characterName(signup)}</span>;
  return <ClassName classId={signup.character.classId}>{signup.character.fullName}</ClassName>;
}

/** « Pseudo · Mage 60 · Givre » */
function details({ playerName, character, spec }: Signup): string {
  const parts = [
    playerName,
    character && `${character.className} ${character.level}`,
    spec && specName(spec),
  ];
  return parts.filter(Boolean).join(' · ');
}

/** Identité d'un inscrit, sa spécialisation, et sa présence si elle est incertaine. */
export function SignupLabel({ signup, showRole }: { signup: Signup; showRole?: boolean }) {
  const { role, attendance, comment } = signup;
  return (
    <div className="flex min-w-0 items-start gap-2">
      {showRole && (
        <span className="mt-1">
          <RoleIcon role={role} />
        </span>
      )}
      <div className="min-w-0 wrap-anywhere">
        <p className="flex flex-wrap items-center gap-x-2">
          <CharacterName signup={signup} />
          {attendance !== 'present' && <AttendanceBadge attendance={attendance} />}
        </p>
        <p className="text-xs text-muted">{details(signup)}</p>
        {comment && <p className="mt-0.5 text-xs italic">« {comment} »</p>}
      </div>
    </div>
  );
}

/** Un inscrit sur une ligne, comme dans l'interface de raid du jeu. Le reste se lit au survol. */
export function SignupLine({ signup }: { signup: Signup }) {
  const { role, attendance, comment } = signup;
  return (
    <div
      className="flex min-w-0 items-start gap-1.5 text-sm"
      title={details(signup) + (comment && `\n« ${comment} »`)}
    >
      <span className="mt-0.5">
        <RoleIcon role={role} />
      </span>
      <span className="min-w-0 wrap-anywhere">
        <CharacterName signup={signup} />
      </span>
      {attendance !== 'present' && (
        <span
          role="img"
          aria-label={ATTENDANCE_LABELS[attendance]}
          title={ATTENDANCE_LABELS[attendance]}
          className="font-semibold text-accent"
        >
          ?
        </span>
      )}
    </div>
  );
}
