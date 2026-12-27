import { type RaidDetail, ROLES } from '@frp/shared';
import { RoleIcon } from './RoleIcon.tsx';

/** Nombre de joueurs de chaque rôle, derrière son icône. */
export function RoleCounts({ counts }: { counts: RaidDetail['presentByRole'] }) {
  return (
    <span className="inline-flex gap-3 align-middle">
      {ROLES.map((role) => (
        <span key={role} className="inline-flex items-center gap-1">
          <RoleIcon role={role} /> {counts[role]}
        </span>
      ))}
    </span>
  );
}
