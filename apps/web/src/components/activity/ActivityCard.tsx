import type { ReactNode } from 'react';
import { Card } from '../ui.tsx';

/** Une partie d'un bilan, avec ce que ses chiffres comptent. */
export function ActivityCard({
  title,
  about,
  children,
}: {
  title: string;
  about?: string;
  children: ReactNode;
}) {
  return (
    <Card>
      <h2 className="text-lg font-semibold">{title}</h2>
      {about && <p className="text-sm text-muted">{about}</p>}
      <div className="mt-3 text-sm">{children}</div>
    </Card>
  );
}
