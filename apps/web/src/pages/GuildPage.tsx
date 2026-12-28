import { type GuildDetail, type GuildMember, MIN_SHEET_LEVEL } from '@frp/shared';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { CharacterDialog } from '../components/character/CharacterDialog.tsx';
import { inputClass } from '../components/form.tsx';
import { GuildSettingsForm } from '../components/guild/GuildSettingsForm.tsx';
import {
  Badge,
  Button,
  buttonClass,
  ClassName,
  LoadState,
  Notice,
  PageTitle,
} from '../components/ui.tsx';
import { loginUrl } from '../lib/api.ts';
import { averageLabel, piecesLabel } from '../lib/gear.ts';
import { guildsQuery, searchMembers } from '../lib/guilds.ts';

export function GuildPage() {
  const query = useQuery(guildsQuery);
  const [search, setSearch] = useState('');
  const [opened, setOpened] = useState<GuildMember | null>(null);
  if (!query.data) {
    return (
      <>
        <PageTitle>Guilde</PageTitle>
        <LoadState query={query} />
      </>
    );
  }
  if (query.data.length === 0) return <NoGuild />;
  return (
    <>
      <PageTitle
        action={
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            aria-label="Chercher un membre"
            placeholder="Nom, classe, spécialisation, métier"
            className={`${inputClass} sm:w-80`}
          />
        }
      >
        {query.data.length > 1 ? 'Guildes' : 'Guilde'}
      </PageTitle>
      <div className="space-y-8">
        {query.data.map((guild) => (
          <GuildSection key={guild.id} guild={guild} search={search} onOpen={setOpened} />
        ))}
      </div>
      {opened && <CharacterDialog character={opened} onClose={() => setOpened(null)} />}
    </>
  );
}

function NoGuild() {
  return (
    <>
      <PageTitle>Guilde</PageTitle>
      <Notice>
        <p className="mb-3">
          Aucun de tes personnages n'est dans une guilde. Si tu viens d'en rejoindre une, déconnecte
          ton personnage en jeu, puis actualise.
        </p>
        <a href={loginUrl('/guilde')} className={buttonClass('secondary')}>
          Actualiser depuis Battle.net
        </a>
      </Notice>
    </>
  );
}

function GuildSection({
  guild,
  search,
  onOpen,
}: {
  guild: GuildDetail;
  search: string;
  onOpen: (member: GuildMember) => void;
}) {
  const [configuring, setConfiguring] = useState(false);
  const found = searchMembers(guild.members, search);
  const { length } = guild.members;
  const count = search.trim() ? `${found.length} sur ${length}` : length;
  return (
    <section>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="min-w-0 text-lg font-semibold wrap-anywhere">
          {guild.name} <span className="font-normal text-muted">({count})</span>
        </h2>
        {guild.canConfigure && (
          <Button
            variant="secondary"
            aria-expanded={configuring}
            onClick={() => setConfiguring(!configuring)}
          >
            Réglages
          </Button>
        )}
      </div>
      {guild.canConfigure && configuring && (
        <GuildSettingsForm guild={guild} onClose={() => setConfiguring(false)} />
      )}
      {guild.syncing && (
        <p role="status" className="mb-3 text-sm text-muted">
          Lecture des fiches chez Blizzard en cours…
        </p>
      )}
      {found.length === 0 && <p className="text-sm text-muted">Aucun membre ne correspond.</p>}
      <ul className="grid gap-2 lg:grid-cols-2">
        {found.map((member) => (
          <li key={member.id}>
            <MemberRow member={member} onOpen={() => onOpen(member)} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function MemberRow({ member, onOpen }: { member: GuildMember; onOpen: () => void }) {
  const { className, classId, fullName, level, sheet, usesApp } = member;
  const details = [`${className} ${level}`, sheet?.specialization, sheet?.professions.join(', ')];
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex h-full w-full cursor-pointer items-center justify-between gap-3 rounded-lg border border-line bg-surface px-4 py-2.5 text-left hover:border-muted"
    >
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
    </button>
  );
}
