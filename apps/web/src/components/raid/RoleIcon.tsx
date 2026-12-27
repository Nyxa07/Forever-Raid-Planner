import { ROLE_LABELS, type Role } from '@frp/shared';

/** Bouclier, croix et épée : dessinés pour le projet, les icônes du jeu appartenant à Blizzard. */
const ICONS: Record<Role, { path: string; color: string }> = {
  tank: { path: 'M8 1l6 2v5c0 3.4-2.4 5.8-6 7-3.6-1.2-6-3.6-6-7V3z', color: 'text-tank' },
  healer: { path: 'M6 1.5h4V6h4.5v4H10v4.5H6V10H1.5V6H6z', color: 'text-healer' },
  dps: {
    path: 'M15 1l-.6 2.9-6.5 6.5-2.3-2.3 6.5-6.5zM3.4 7.2l5.4 5.4-1.2 1.2-5.4-5.4zM4.2 10.4l1.4 1.4-3 3-1.4-1.4z',
    color: 'text-dps',
  },
};

function Shape({ role }: { role: Role }) {
  const { path, color } = ICONS[role];
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" className={`size-4 shrink-0 fill-current ${color}`}>
      <path d={path} />
    </svg>
  );
}

/** Icône seule, nommée au survol et pour les lecteurs d'écran. */
export function RoleIcon({ role }: { role: Role }) {
  return (
    <span role="img" aria-label={ROLE_LABELS[role]} title={ROLE_LABELS[role]}>
      <Shape role={role} />
    </span>
  );
}

/** Icône suivie du nom du rôle. */
export function RoleLabel({ role }: { role: Role }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <Shape role={role} />
      {ROLE_LABELS[role]}
    </span>
  );
}
