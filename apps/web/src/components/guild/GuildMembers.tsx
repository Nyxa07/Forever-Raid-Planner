import { type GuildDetail, type GuildMember, MIN_SHEET_LEVEL } from '@frp/shared';
import { useState } from 'react';
import { averageLabel, piecesLabel } from '../../lib/gear.ts';
import { searchMembers } from '../../lib/guilds.ts';
import { CharacterPanel } from '../character/CharacterPanel.tsx';
import { CharacterRow } from '../character/CharacterRow.tsx';
import { inputClass } from '../form.tsx';
import { Badge, ClassName } from '../ui.tsx';

export function GuildMembers({ guild }: { guild: GuildDetail }) {
  const { members, syncing } = guild;
  const [search, setSearch] = useState('');
  const [opened, setOpened] = useState<GuildMember | null>(null);
  const found = searchMembers(members, search);
  const { length } = members;
  const count = search.trim() ? `${found.length} sur ${length}` : length;
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          aria-label="Chercher un membre"
          placeholder="Nom, classe, spécialisation, métier"
          className={`${inputClass} sm:w-80`}
        />
        <p className="text-sm text-muted">
          {count} {length > 1 ? 'membres' : 'membre'}
        </p>
      </div>
      {syncing && (
        <p role="status" className="mb-3 text-sm text-muted">
          Lecture des fiches chez Blizzard en cours…
        </p>
      )}
      {found.length === 0 && <p className="text-sm text-muted">Aucun membre ne correspond.</p>}
      <ul className="grid gap-2 lg:grid-cols-2">
        {found.map((member) => (
          <li key={member.id}>
            <CharacterRow isOpen={member.id === opened?.id} onOpen={() => setOpened(member)}>
              <MemberSummary member={member} />
            </CharacterRow>
          </li>
        ))}
      </ul>
      {opened && <CharacterPanel character={opened} onClose={() => setOpened(null)} />}
    </>
  );
}

function MemberSummary({ member }: { member: GuildMember }) {
  const { className, classId, fullName, level, sheet, usesApp } = member;
  const details = [`${className} ${level}`, sheet?.specialization, sheet?.professions.join(', ')];
  return (
    <>
      <span className="min-w-0 wrap-anywhere">
        <span className="flex flex-wrap items-center gap-x-2">
          <ClassName classId={classId}>{fullName}</ClassName>
          {usesApp && <Badge>Sur l'app</Badge>}
        </span>
        <span className="block text-xs text-muted">{details.filter(Boolean).join(' · ')}</span>
      </span>
      <span className="max-w-28 shrink-0 text-right text-sm sm:max-w-none">
        {sheet ? (
          <>
            {averageLabel(sheet.gear)}
            <span className="block text-xs text-muted">{piecesLabel(sheet.gear)}</span>
          </>
        ) : (
          <span className="text-xs text-muted">
            {level < MIN_SHEET_LEVEL ? `Avant le niveau ${MIN_SHEET_LEVEL}` : 'Fiche non lue'}
          </span>
        )}
      </span>
    </>
  );
}
