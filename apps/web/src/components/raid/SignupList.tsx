import { ATTENDANCES, type RaidDetail, ROLES, type Role, type Signup } from '@frp/shared';
import { useState } from 'react';
import { Button, Card } from '../ui.tsx';
import { EquipmentDialog } from './EquipmentDialog.tsx';
import { RoleLabel } from './RoleIcon.tsx';
import { SignupLabel } from './SignupLabel.tsx';

export function SignupList({ raid, mine }: { raid: RaidDetail; mine: Signup | null }) {
  const [inspected, setInspected] = useState<Signup | null>(null);
  const canInspect = (signup: Signup) =>
    signup.character !== null && (raid.isManager || signup.id === mine?.id);

  return (
    <section>
      <h2 className="mb-3 text-lg font-semibold">Inscrits ({raid.signups.length})</h2>
      {raid.signups.length === 0 ? (
        <p className="text-sm text-muted">Personne pour l'instant. Partage le lien du raid.</p>
      ) : (
        <div className="grid items-start gap-3 lg:grid-cols-3">
          {ROLES.map((role) => (
            <RoleCard
              key={role}
              role={role}
              signups={raid.signups.filter((signup) => signup.role === role)}
              canInspect={canInspect}
              onInspect={setInspected}
            />
          ))}
        </div>
      )}
      {inspected && (
        <EquipmentDialog raidId={raid.id} signup={inspected} onClose={() => setInspected(null)} />
      )}
    </section>
  );
}

function RoleCard({
  role,
  signups,
  canInspect,
  onInspect,
}: {
  role: Role;
  signups: Signup[];
  canInspect: (signup: Signup) => boolean;
  onInspect: (signup: Signup) => void;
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
      <ul className="space-y-3">
        {[...present, ...maybe, ...absent].map((signup) => (
          <li key={signup.id} className="flex items-start justify-between gap-2">
            <SignupLabel signup={signup} />
            {canInspect(signup) && (
              <Button
                variant="secondary"
                className="shrink-0 px-2.5 text-xs"
                onClick={() => onInspect(signup)}
              >
                Équipement
              </Button>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}
