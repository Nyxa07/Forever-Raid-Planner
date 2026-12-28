import {
  type CharacterSheet,
  type EquipmentItem,
  formatParis,
  type Profession,
  type Specialization,
} from '@frp/shared';
import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { sheetQuery } from '../../lib/characters.ts';
import { QUALITIES } from '../../lib/colors.ts';
import { averageLabel, piecesLabel } from '../../lib/gear.ts';
import { Dialog } from '../Dialog.tsx';
import { ClassName, LoadState } from '../ui.tsx';

/** Fiche d'un personnage : le sien, celui d'un camarade de guilde ou d'un inscrit à son raid. */
export function CharacterDialog({
  character,
  onClose,
}: {
  character: { id: number; fullName: string; classId: number };
  onClose: () => void;
}) {
  const query = useQuery(sheetQuery(character.id));
  return (
    <Dialog
      title={<ClassName classId={character.classId}>{character.fullName}</ClassName>}
      onClose={onClose}
    >
      {query.data ? <Sheet sheet={query.data} /> : <LoadState query={query} />}
    </Dialog>
  );
}

function Sheet({ sheet }: { sheet: CharacterSheet }) {
  const { character, equipment, specializations, professions, lastPlayedAt, checkedAt } = sheet;
  const { className, raceName, level, guild } = character;
  return (
    <>
      <div className="text-sm text-muted">
        <p>{[`${className} ${level}`, raceName, guild?.name].filter(Boolean).join(' · ')}</p>
        {lastPlayedAt && <p>Dernière partie : {formatParis(lastPlayedAt)}</p>}
        <p>Fiche vérifiée : {formatParis(checkedAt)}</p>
      </div>
      {specializations.length > 0 && (
        <Part title={specializations.length > 1 ? 'Spécialisations' : 'Spécialisation'}>
          {specializations.map((specialization, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: la liste ne change jamais d'ordre
            <SpecializationRow key={index} specialization={specialization} />
          ))}
        </Part>
      )}
      {professions.length > 0 && (
        <Part title="Métiers">
          {professions.map((profession) => (
            <ProfessionRow key={profession.name} profession={profession} />
          ))}
        </Part>
      )}
      <Part title="Équipement">
        <li className="text-sm text-muted">
          {[averageLabel(equipment), piecesLabel(equipment)].filter(Boolean).join(', ')}
        </li>
        {equipment.items.map((item) => (
          <ItemRow key={item.slot} item={item} />
        ))}
      </Part>
    </>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-1.5 font-semibold">{title}</h3>
      <ul className="space-y-1.5">{children}</ul>
    </section>
  );
}

function SpecializationRow({
  specialization: { trees, isActive },
}: {
  specialization: Specialization;
}) {
  const [main, ...others] = trees;
  return (
    <li className="text-sm">
      {main?.name} {main?.points}
      <span className="text-muted">
        {others.map((tree) => ` · ${tree.name} ${tree.points}`)}
        {!isActive && ' (inactive)'}
      </span>
    </li>
  );
}

function ProfessionRow({ profession: { name, level, maxLevel } }: { profession: Profession }) {
  return (
    <li className="flex justify-between gap-3 text-sm">
      {name}
      <span className="text-muted">
        {level} / {maxLevel}
      </span>
    </li>
  );
}

function ItemRow({ item }: { item: EquipmentItem }) {
  const quality = QUALITIES[item.quality];
  const level = item.itemLevel === null ? 'ilvl inconnu' : `ilvl ${item.itemLevel}`;
  return (
    <li className="flex gap-3 py-0.5">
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
