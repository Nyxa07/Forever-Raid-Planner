import type { Character } from '@frp/shared';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { CharacterPanel } from '../components/character/CharacterPanel.tsx';
import { CharacterRow } from '../components/character/CharacterRow.tsx';
import { buttonClass, ClassName, Notice, PageTitle } from '../components/ui.tsx';
import { loginUrl } from '../lib/api.ts';
import { charactersQuery } from '../lib/characters.ts';

const FACTIONS = { ALLIANCE: 'Alliance', HORDE: 'Horde', NEUTRAL: 'Neutre' };

export function CharactersPage() {
  const characters = useQuery(charactersQuery);
  const [opened, setOpened] = useState<Character | null>(null);
  return (
    <>
      <PageTitle
        action={
          <a href={loginUrl('/personnages')} className={buttonClass('secondary')}>
            Actualiser depuis Battle.net
          </a>
        }
      >
        Mes personnages
      </PageTitle>
      {characters.isPending && <p className="text-muted">Chargement…</p>}
      {characters.isError && <Notice tone="error">{characters.error.message}</Notice>}
      {characters.data?.length === 0 && (
        <Notice>
          Aucun personnage WoW Forever trouvé. Déconnecte ton personnage en jeu, puis actualise.
        </Notice>
      )}
      <ul className="grid gap-3 sm:grid-cols-2">
        {characters.data?.map((c) => (
          <li key={c.id}>
            <CharacterRow isOpen={c.id === opened?.id} onOpen={() => setOpened(c)}>
              <CharacterSummary character={c} />
            </CharacterRow>
          </li>
        ))}
      </ul>
      {opened && <CharacterPanel character={opened} onClose={() => setOpened(null)} />}
    </>
  );
}

function CharacterSummary({ character: c }: { character: Character }) {
  return (
    <>
      <span className="min-w-0">
        <span className="block truncate">
          <ClassName classId={c.classId}>{c.fullName}</ClassName>
        </span>
        <span className="block text-sm text-muted">
          {[c.className, c.raceName, c.guild && `<${c.guild.name}>`].filter(Boolean).join(' · ')}
        </span>
      </span>
      <span className="shrink-0 text-right text-sm">
        <span className="block">Niveau {c.level}</span>
        <span className="block text-muted">
          {[FACTIONS[c.faction], c.rulesetName].filter(Boolean).join(' · ')}
        </span>
      </span>
    </>
  );
}
