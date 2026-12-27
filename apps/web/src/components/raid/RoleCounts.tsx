import { type RaidDetail, ROLE_LABELS, ROLES } from '@frp/shared';

/** « Tank 2 · Soin 3 · DPS 10 » */
export function RoleCounts({ counts }: { counts: RaidDetail['presentByRole'] }) {
  return <>{ROLES.map((role) => `${ROLE_LABELS[role]} ${counts[role]}`).join(' · ')}</>;
}
