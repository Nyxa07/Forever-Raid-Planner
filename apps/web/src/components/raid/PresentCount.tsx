import type { RaidSummary } from '@frp/shared';
import { RoleCounts } from './RoleCounts.tsx';

/** « 15 présents sur 20 », et combien par rôle. */
export function PresentCount({ raid }: { raid: RaidSummary }) {
  const { tank, healer, dps } = raid.presentByRole;
  const total = tank + healer + dps;
  return (
    <>
      {total} {total > 1 ? 'présents' : 'présent'} sur {raid.raidSize} ·{' '}
      <RoleCounts counts={raid.presentByRole} />
    </>
  );
}
