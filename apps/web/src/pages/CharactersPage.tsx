import type { Character } from '@frp/shared';
import { useQuery } from '@tanstack/react-query';
import { buttonClass, ClassName, Notice, PageTitle } from '../components/ui.tsx';
import { loginUrl } from '../lib/api.ts';
import { charactersQuery } from '../lib/characters.ts';

const FACTIONS = { ALLIANCE: 'Alliance', HORDE: 'Horde', NEUTRAL: 'Neutre' };

export function CharactersPage() {
  const characters = useQuery(charactersQuery);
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
          <CharacterRow key={c.id} character={c} />
        ))}
      </ul>
    </>
  );
}

function CharacterRow({ character: c }: { character: Character }) {
  return (
    <li className="flex items-center justify-between gap-3 rounded-lg border border-line bg-surface p-4">
      <div className="min-w-0">
        <p className="truncate">
          <ClassName classId={c.classId}>{c.fullName}</ClassName>
        </p>
        <p className="text-sm text-muted">
          {[c.className, c.raceName, c.guild && `<${c.guild.name}>`].filter(Boolean).join(' · ')}
        </p>
      </div>
      <div className="shrink-0 text-right text-sm">
        <p>Niveau {c.level}</p>
        <p className="text-muted">
          {[FACTIONS[c.faction], c.rulesetName].filter(Boolean).join(' · ')}
        </p>
      </div>
    </li>
  );
}
