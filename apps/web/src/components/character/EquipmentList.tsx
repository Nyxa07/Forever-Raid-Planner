import type { EquipmentItem } from '@frp/shared';
import {
  type FocusEvent,
  type ReactNode,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { QUALITIES } from '../../lib/colors.ts';
import { useMediaQuery } from '../../lib/useMediaQuery.ts';
import { ItemDetails } from './ItemDetails.tsx';

/**
 * Une souris, et assez de place à droite de la fiche, large de 28rem, pour y montrer en entier la plus
 * longue des pièces d'ensemble. Ailleurs, les détails se déplient sous la pièce.
 */
const TOOLTIP_FITS =
  '(hover: hover) and (pointer: fine) and (((min-width: 60rem) and (min-height: 40rem)) or ((min-width: 78rem) and (min-height: 30rem)))';
/** Écart entre l'infobulle, la fiche et les bords de l'écran. */
const GAP = 8;

/** Fait défiler la fiche si ce qui vient de se déplier en dépasse. */
const reveal = (element: HTMLElement | null) => element?.scrollIntoView({ block: 'nearest' });

/** Pièces portées. Les détails d'une seule se montrent à la fois. */
export function EquipmentList({ items }: { items: EquipmentItem[] }) {
  const hasTooltip = useMediaQuery(TOOLTIP_FITS);
  const [openSlot, setOpenSlot] = useState<string | null>(null);
  return items.map((item) => (
    <ItemRow
      key={item.slot}
      item={item}
      hasTooltip={hasTooltip}
      isOpen={item.slot === openSlot}
      onOpen={() => setOpenSlot(item.slot)}
      onClose={() => setOpenSlot((slot) => (slot === item.slot ? null : slot))}
    />
  ));
}

function ItemRow({
  item,
  hasTooltip,
  isOpen,
  onOpen,
  onClose,
}: {
  item: EquipmentItem;
  hasTooltip: boolean;
  isOpen: boolean;
  onOpen: () => void;
  onClose: () => void;
}) {
  const tooltipId = useId();
  /** Fermée par Échap, l'infobulle ne se rouvre pas tant que la souris reste sur la ligne. */
  const isDismissed = useRef(false);
  const quality = QUALITIES[item.quality];
  const level = item.itemLevel === null ? null : `ilvl ${item.itemLevel}`;
  const isUnfolded = isOpen && !hasTooltip;
  const triggers = hasTooltip
    ? {
        // Et non l'entrée de la souris : défiler au clavier amène aussi des lignes sous une souris immobile.
        onMouseMove: () => isDismissed.current || onOpen(),
        onMouseEnter: () => {
          isDismissed.current = false;
        },
        onMouseLeave: onClose,
        onFocus: (event: FocusEvent) => event.target.matches(':focus-visible') && onOpen(),
        onBlur: onClose,
        onClick: onOpen,
        'aria-describedby': isOpen ? tooltipId : undefined,
      }
    : { onClick: isOpen ? onClose : onOpen, 'aria-expanded': isOpen };
  const name = (
    <span className="block font-medium" style={{ color: quality?.color }}>
      {item.name}
    </span>
  );
  return (
    <li>
      <button
        type="button"
        className={`-mx-2 flex w-[calc(100%+1rem)] ${hasTooltip ? 'cursor-help' : 'cursor-pointer'} items-start gap-3 rounded-md px-2 py-1 text-left ${isOpen ? 'bg-raised' : ''}`}
        {...triggers}
      >
        {item.iconUrl ? (
          <img src={item.iconUrl} alt="" className="size-10 shrink-0 rounded border border-line" />
        ) : (
          <span className="size-10 shrink-0 rounded border border-line bg-raised" />
        )}
        <span className="min-w-0 flex-1 text-sm wrap-anywhere">
          {name}
          <span className="block text-xs text-muted">
            {[item.slotName, level ?? 'ilvl inconnu', quality?.label].filter(Boolean).join(' · ')}
          </span>
          {/* Dépliés, les détails les montrent déjà. */}
          {!isUnfolded &&
            item.enchantments.map((enchantment) => (
              <span key={enchantment} className="block text-xs text-ok">
                {enchantment}
              </span>
            ))}
        </span>
        <Chevron className={hasTooltip ? '-rotate-90' : isOpen ? 'rotate-180' : ''} />
      </button>
      {isUnfolded && (
        <div
          ref={reveal}
          className="mt-1 mb-2 scroll-mt-16 scroll-mb-4 rounded-md border border-line bg-raised p-3"
        >
          <ItemDetails item={item} />
        </div>
      )}
      {isOpen && hasTooltip && (
        <Tooltip
          id={tooltipId}
          onEscape={() => {
            isDismissed.current = true;
            onClose();
          }}
        >
          <span className="text-sm">{name}</span>
          {level && <span className="block text-xs text-accent">{level}</span>}
          <ItemDetails item={item} />
        </Tooltip>
      )}
    </li>
  );
}

/** Infobulle à droite de la fiche, à la hauteur de son élément parent. */
function Tooltip({
  id,
  onEscape,
  children,
}: {
  id: string;
  onEscape: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [{ left, top }, setPosition] = useState({ left: 0, top: 0 });
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== 'Escape') return;
    // Sinon la fiche se fermerait aussi.
    event.preventDefault();
    onEscape();
  });
  useLayoutEffect(() => {
    const row = ref.current?.parentElement;
    const dialog = row?.closest('dialog');
    if (!row || !dialog) return;
    const align = () =>
      setPosition({
        left: dialog.getBoundingClientRect().right + GAP,
        top: row.getBoundingClientRect().top,
      });
    align();
    const listening = new AbortController();
    const { signal } = listening;
    // En capture : c'est la fiche qui défile, et son défilement ne remonte pas.
    document.addEventListener('scroll', align, { capture: true, signal });
    window.addEventListener('resize', align, { signal });
    document.addEventListener('keydown', onKeyDown, { signal });
    return () => listening.abort();
  }, []);

  return (
    <div
      ref={ref}
      className="pointer-events-none fixed flex flex-col"
      style={{ top: GAP, right: GAP, bottom: GAP, left }}
    >
      {/* Se réduit quand l'infobulle, plus bas, sortirait de l'écran. */}
      <div style={{ height: Math.max(0, top - GAP) }} />
      <div
        id={id}
        role="tooltip"
        className="w-fit max-w-sm shrink-0 rounded-md border border-line bg-raised p-3 shadow-xl shadow-black/50"
      >
        {children}
      </div>
    </div>
  );
}

function Chevron({ className }: { className: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden="true"
      className={`mt-3 size-4 shrink-0 fill-none stroke-muted/60 stroke-2 ${className}`}
    >
      <path d="m4 6 4 4 4-4" />
    </svg>
  );
}
