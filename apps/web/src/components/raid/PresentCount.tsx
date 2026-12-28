import type { RaidSummary } from '@frp/shared';
import { countPresent } from '../../lib/raids.ts';
import { RoleCounts } from './RoleCounts.tsx';

/** « 15 présents sur 20 », et combien par rôle. */
export function PresentCount({ raid }: { raid: RaidSummary }) {
  const total = countPresent(raid);
  return (
    <>
      {total} {total > 1 ? 'présents' : 'présent'} sur {raid.raidSize} ·{' '}
      <RoleCounts counts={raid.presentByRole} />
    </>
  );
}
