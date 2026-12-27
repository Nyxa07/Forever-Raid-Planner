import type { RaidSummary } from '@frp/shared';
import { RoleCounts } from './RoleCounts.tsx';

/** « 15 présents sur 20 (Tank 2 · Soin 3 · DPS 10) » */
export function PresentCount({ raid }: { raid: RaidSummary }) {
  const { tank, healer, dps } = raid.presentByRole;
  const total = tank + healer + dps;
  return (
    <>
      {total} {total > 1 ? 'présents' : 'présent'} sur {raid.groupSize} (
      <RoleCounts counts={raid.presentByRole} />)
    </>
  );
}
