import type { RaidSummary } from '@frp/shared';
import { Badge } from '../ui.tsx';

export function RaidBadges({ raid }: { raid: RaidSummary }) {
  return (
    <>
      {raid.isManager && <Badge tone="accent">Gestionnaire</Badge>}
      {raid.status === 'closed' && <Badge>Clos</Badge>}
      {raid.status === 'cancelled' && <Badge tone="danger">Annulé</Badge>}
    </>
  );
}
