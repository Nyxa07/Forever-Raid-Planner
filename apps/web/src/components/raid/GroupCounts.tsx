import { GROUP_SIZE, type Signup } from '@frp/shared';
import { countByRole } from '../../lib/roster.ts';
import { RoleCounts } from './RoleCounts.tsx';

/** Places prises dans un groupe, en rouge s'il déborde : « 6/5 ». */
export function GroupCount({ count }: { count: number }) {
  const excess = count - GROUP_SIZE;
  return (
    <span className={`text-xs ${excess > 0 ? 'font-semibold text-danger' : 'text-muted'}`}>
      {count}/{GROUP_SIZE}
      {excess > 0 && <span className="sr-only"> : {excess} de trop</span>}
    </span>
  );
}

/** Joueurs placés dans l'ensemble des groupes, et combien par rôle. */
export function PlacedCount({ members, raidSize }: { members: Signup[]; raidSize: number }) {
  return (
    <p className="text-sm text-muted">
      {members.length} {members.length > 1 ? 'joueurs placés' : 'joueur placé'} sur {raidSize} ·{' '}
      <RoleCounts counts={countByRole(members)} />
    </p>
  );
}
