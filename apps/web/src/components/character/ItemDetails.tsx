import type { EquipmentItem } from '@frp/shared';

/** Ce que l'infobulle du jeu dit d'une pièce sous son nom, dans le même ordre. */
export function ItemDetails({ item: { details, enchantments } }: { item: EquipmentItem }) {
  const { restrictions, position, type, weapon, armor, stats, effects, set, requirements } =
    details;
  const basics = stats.filter((stat) => !stat.isBonus).map((stat) => stat.text);
  const bonuses = stats.filter((stat) => stat.isBonus).map((stat) => stat.text);
  return (
    <div className="text-xs wrap-anywhere">
      <Lines texts={restrictions} />
      <Pair left={position} right={type} />
      {weapon && (
        <>
          <Pair left={weapon.damage} right={weapon.speed} />
          <Lines texts={[weapon.dps]} />
        </>
      )}
      <Lines texts={[armor, ...basics]} />
      <Lines texts={[...enchantments, ...bonuses, ...effects]} className="text-ok" />
      {set && (
        <div className="my-1.5">
          <p className="text-accent">{set.name}</p>
          {set.bonuses.map(({ text, isActive }) => (
            <p key={text} className={isActive ? 'text-ok' : 'text-muted'}>
              {text}
            </p>
          ))}
        </div>
      )}
      <Lines texts={requirements} className="text-muted" />
    </div>
  );
}

function Lines({ texts, className }: { texts: (string | null)[]; className?: string }) {
  return texts.map(
    (text) =>
      text && (
        <p key={text} className={className}>
          {text}
        </p>
      ),
  );
}

/** Deux textes aux deux bouts d'une ligne ; un seul reste à gauche. */
function Pair({ left, right }: { left: string | null; right: string | null }) {
  if (!left && !right) return null;
  return (
    <p className="flex justify-between gap-4">
      {left && <span>{left}</span>}
      {right && <span>{right}</span>}
    </p>
  );
}
