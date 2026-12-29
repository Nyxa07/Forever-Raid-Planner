import { RESISTANCE_COLORS } from '../../lib/colors.ts';
import type { StatisticGroupId, StatisticRow, StatisticsView } from '../../lib/statistics.ts';
import { Chevron } from '../ui.tsx';

/** Statistiques totales : celles qui comptent, puis les autres, à déplier groupe par groupe. */
export function StatisticList({
  statistics: { main, groups },
  openGroups,
  onToggle,
}: {
  statistics: StatisticsView;
  openGroups: StatisticGroupId[];
  onToggle: (id: StatisticGroupId) => void;
}) {
  return (
    <>
      <li className="text-sm text-muted">
        Relevées à la dernière déconnexion, buffs et malus actifs compris.
      </li>
      {main.length > 0 && (
        <li>
          <Rows rows={main} />
        </li>
      )}
      {groups.map(({ id, title, rows }) => {
        const isOpen = openGroups.includes(id);
        return (
          <li key={id} className="border-t border-line">
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => onToggle(id)}
              className="flex w-full cursor-pointer items-center justify-between gap-3 pt-2 pb-0.5 text-left text-sm font-medium"
            >
              {title}
              <Chevron className={isOpen ? 'rotate-180' : ''} />
            </button>
            {isOpen && <Rows rows={rows} />}
          </li>
        );
      })}
    </>
  );
}

function Rows({ rows }: { rows: StatisticRow[] }) {
  return (
    <dl className="space-y-1 text-sm">
      {rows.map(({ id, label, value }) => {
        const color = RESISTANCE_COLORS[id];
        return (
          <div key={id} className="flex justify-between gap-3">
            <dt className="flex items-center gap-2 text-muted">
              {color && (
                <span className="size-2.5 rounded-full" style={{ backgroundColor: color }} />
              )}
              {label}
            </dt>
            <dd className="text-right tabular-nums">{value}</dd>
          </div>
        );
      })}
    </dl>
  );
}
