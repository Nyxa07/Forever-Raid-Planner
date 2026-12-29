import {
  ATTENDANCES,
  type Character,
  type RaidDetail,
  ROLES,
  type Role,
  type Signup,
} from '@frp/shared';
import { useState } from 'react';
import { CharacterPanel } from '../character/CharacterPanel.tsx';
import { CharacterRow } from '../character/CharacterRow.tsx';
import { Card } from '../ui.tsx';
import { RoleLabel } from './RoleIcon.tsx';
import { SignupLabel } from './SignupLabel.tsx';

export function SignupList({ raid }: { raid: RaidDetail }) {
  const [opened, setOpened] = useState<Character | null>(null);

  return (
    <section>
      <h2 className="mb-3 text-lg font-semibold">Inscrits ({raid.signups.length})</h2>
      {raid.signups.length === 0 ? (
        <p className="text-sm text-muted">Personne pour l'instant. Partage le lien du raid.</p>
      ) : (
        <div className="@container">
          <div className="grid items-start gap-3 @xl:grid-cols-2 @min-[58rem]:grid-cols-4">
            {ROLES.map((role) => (
              <RoleCard
                key={role}
                role={role}
                signups={raid.signups.filter((signup) => signup.role === role)}
                openedId={opened?.id}
                onOpen={setOpened}
              />
            ))}
          </div>
        </div>
      )}
      {opened && <CharacterPanel character={opened} onClose={() => setOpened(null)} />}
    </section>
  );
}

function RoleCard({
  role,
  signups,
  openedId,
  onOpen,
}: {
  role: Role;
  signups: Signup[];
  openedId: number | undefined;
  onOpen: (character: Character) => void;
}) {
  const [present, maybe, absent] = ATTENDANCES.map((attendance) =>
    signups.filter((signup) => signup.attendance === attendance),
  ) as [Signup[], Signup[], Signup[]];
  const counts = [
    `${present.length} ${present.length > 1 ? 'présents' : 'présent'}`,
    maybe.length > 0 && `${maybe.length} peut-être`,
    absent.length > 0 && `${absent.length} ${absent.length > 1 ? 'absents' : 'absent'}`,
  ];
  return (
    <Card className="space-y-3">
      <div>
        <h3 className="font-semibold">
          <RoleLabel role={role} />
        </h3>
        <p className="text-xs text-muted">{counts.filter(Boolean).join(' · ')}</p>
      </div>
      <ul className="space-y-1.5">
        {[...present, ...maybe, ...absent].map((signup) => {
          const { id, character, sheetVisible } = signup;
          return (
            <li key={id}>
              {character && sheetVisible ? (
                <CharacterRow
                  compact
                  isOpen={character.id === openedId}
                  onOpen={() => onOpen(character)}
                >
                  <SignupLabel signup={signup} />
                </CharacterRow>
              ) : (
                // Même retrait qu'une ligne cliquable, sans son contour.
                <div className="border border-transparent px-2.5 py-1.5">
                  <SignupLabel signup={signup} />
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
