import type { ReactNode } from 'react';

/** La seconde part, en gris, est celle qui compte moins. */
const COLORS = ['bg-accent', 'bg-muted/60'];

export interface Bar {
  id: string | number;
  label: ReactNode;
  /** Ce que mesure la barre, écrit en entier : elle n'est là que pour comparer d'un coup d'œil. */
  value: string;
  /** Parts successives de la largeur, de 0 à 1. */
  shares: number[];
}

/** Barres comparées entre elles ou, avec `hasLimit`, chacune à sa limite, dont le fond se voit alors. */
export function BarList({ bars, hasLimit = false }: { bars: Bar[]; hasLimit?: boolean }) {
  // Seule et sans limite, une barre serait toujours pleine : elle ne dirait rien.
  const isCompared = hasLimit || bars.length > 1;
  return (
    <ul className="space-y-3">
      {bars.map(({ id, label, value, shares }) => (
        <li key={id}>
          <p className="flex justify-between gap-3">
            <span className="min-w-0 wrap-anywhere">{label}</span>{' '}
            <span className="text-right">{value}</span>
          </p>
          {isCompared && (
            <div
              aria-hidden="true"
              className={`mt-1 flex h-2 gap-0.5 rounded-r ${hasLimit ? 'bg-accent/15' : ''}`}
            >
              {shares.map(
                (share, index) =>
                  share > 0 && (
                    <span
                      // biome-ignore lint/suspicious/noArrayIndexKey: une part se reconnaît à son rang.
                      key={index}
                      className={`last:rounded-r ${COLORS[index]}`}
                      style={{ width: `${Math.min(share, 1) * 100}%` }}
                    />
                  ),
              )}
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Ce que veut dire chaque couleur, quand il y en a deux. */
export function Legend({ labels }: { labels: string[] }) {
  return (
    <p className="mb-3 flex flex-wrap gap-x-4 text-muted">
      {labels.map((label, index) => (
        <span key={label} className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className={`size-2.5 rounded-xs ${COLORS[index]}`} />
          {label}
        </span>
      ))}
    </p>
  );
}
