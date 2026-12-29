import {
  type CharacterSheet,
  formatParis,
  type Profession,
  type Specialization,
} from '@frp/shared';
import { useQuery } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import { sheetQuery } from '../../lib/characters.ts';
import { averageLabel, piecesLabel } from '../../lib/gear.ts';
import { type StatisticGroupId, viewStatistics } from '../../lib/statistics.ts';
import { Panel } from '../Panel.tsx';
import { ClassName, LoadState } from '../ui.tsx';
import { EquipmentList } from './EquipmentList.tsx';
import { StatisticList } from './StatisticList.tsx';

/** Fiche d'un personnage : le sien, celui d'un camarade de guilde ou d'un inscrit à son raid. */
export function CharacterPanel({
  character,
  onClose,
}: {
  character: { id: number; fullName: string; classId: number };
  onClose: () => void;
}) {
  const query = useQuery(sheetQuery(character.id));
  /** Gardés ici, hors du contenu : ils restent dépliés d'un personnage à l'autre. */
  const [openGroups, setOpenGroups] = useState<StatisticGroupId[]>([]);
  const toggleGroup = (id: StatisticGroupId) =>
    setOpenGroups((open) =>
      open.includes(id) ? open.filter((other) => other !== id) : [...open, id],
    );
  return (
    <Panel
      subject={character.id}
      title={<ClassName classId={character.classId}>{character.fullName}</ClassName>}
      onClose={onClose}
    >
      {query.data ? (
        <Sheet sheet={query.data} openGroups={openGroups} onToggleGroup={toggleGroup} />
      ) : (
        <LoadState query={query} />
      )}
    </Panel>
  );
}

function Sheet({
  sheet,
  openGroups,
  onToggleGroup,
}: {
  sheet: CharacterSheet;
  openGroups: StatisticGroupId[];
  onToggleGroup: (id: StatisticGroupId) => void;
}) {
  const { character, equipment, specializations, professions, lastPlayedAt, checkedAt } = sheet;
  const statistics = viewStatistics(sheet);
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
      {statistics && (
        <Part title="Statistiques">
          <StatisticList statistics={statistics} openGroups={openGroups} onToggle={onToggleGroup} />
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
        <EquipmentList items={equipment.items} />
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
