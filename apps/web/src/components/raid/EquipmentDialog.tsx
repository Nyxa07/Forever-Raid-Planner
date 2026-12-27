import type { Equipment, EquipmentItem, Signup } from '@frp/shared';
import { useQuery } from '@tanstack/react-query';
import { QUALITIES } from '../../lib/colors.ts';
import { equipmentQuery } from '../../lib/raids.ts';
import { Dialog } from '../Dialog.tsx';
import { LoadState } from '../ui.tsx';
import { characterName } from './SignupLabel.tsx';

export function EquipmentDialog({
  raidId,
  signup,
  onClose,
}: {
  raidId: string;
  signup: Signup;
  onClose: () => void;
}) {
  const query = useQuery(equipmentQuery(raidId, signup.id));
  return (
    <Dialog title={`Équipement de ${characterName(signup)}`} onClose={onClose}>
      {query.data ? (
        <>
          <p className="text-sm">{averageLabel(query.data)}</p>
          <ul className="space-y-3">
            {query.data.items.map((item) => (
              <ItemRow key={item.slot} item={item} />
            ))}
          </ul>
        </>
      ) : (
        <LoadState query={query} />
      )}
    </Dialog>
  );
}

function averageLabel({ averageItemLevel, knownItemLevels, countedItems }: Equipment): string {
  if (averageItemLevel === null) return 'ilvl moyen inconnu';
  const pieces = `${knownItemLevels} ${knownItemLevels > 1 ? 'pièces' : 'pièce'}`;
  return `ilvl moyen ≈ ${Math.round(averageItemLevel)}, ${pieces} sur ${countedItems}`;
}

function ItemRow({ item }: { item: EquipmentItem }) {
  const quality = QUALITIES[item.quality];
  const level = item.itemLevel === null ? 'ilvl inconnu' : `ilvl ${item.itemLevel}`;
  return (
    <li className="flex gap-3">
      {item.iconUrl ? (
        <img src={item.iconUrl} alt="" className="size-10 shrink-0 rounded border border-line" />
      ) : (
        <span className="size-10 shrink-0 rounded border border-line bg-raised" />
      )}
      <div className="min-w-0 text-sm wrap-anywhere">
        <p className="font-medium" style={{ color: quality?.color }}>
          {item.name}
        </p>
        <p className="text-xs text-muted">
          {[item.slotName, level, quality?.label].filter(Boolean).join(' · ')}
        </p>
        {item.enchantments.map((enchantment) => (
          <p key={enchantment} className="text-xs text-ok">
            {enchantment}
          </p>
        ))}
      </div>
    </li>
  );
}
