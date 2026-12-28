import type { OwnCharacter, RaidDetail, RaidInput, RaidPatch } from '@frp/shared';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { RaidForm } from '../components/raid/RaidForm.tsx';
import { LoadState, Notice, PageTitle } from '../components/ui.tsx';
import { charactersQuery } from '../lib/characters.ts';
import { raidGuildsOf } from '../lib/guilds.ts';
import { raidApi, raidQuery, useRaidMutation } from '../lib/raids.ts';

export function EditRaidPage() {
  const { id = '' } = useParams();
  // Le formulaire garde ses valeurs d'ouverture : attendre celles du moment, pas celles du cache.
  const query = useQuery({ ...raidQuery(id), refetchOnMount: 'always' });
  const characters = useQuery(charactersQuery);
  if (!query.data || !query.isFetchedAfterMount) return <LoadState query={query} />;
  if (!characters.data) return <LoadState query={characters} />;
  return (
    <>
      <PageTitle>Modifier le raid</PageTitle>
      {query.data.isManager ? (
        <EditForm raid={query.data} characters={characters.data} />
      ) : (
        <Notice>Seuls les gestionnaires du raid peuvent le modifier.</Notice>
      )}
    </>
  );
}

function EditForm({ raid, characters }: { raid: RaidDetail; characters: OwnCharacter[] }) {
  const navigate = useNavigate();
  const page = `/raids/${raid.id}`;
  const [opened] = useState(raid);
  const { guildId, guildName } = opened;
  const current = guildId === null ? undefined : { id: guildId, name: guildName ?? 'actuelle' };
  const update = useRaidMutation((patch: RaidPatch) => raidApi.update(raid.id, patch));
  return (
    <RaidForm
      initial={opened}
      guilds={raidGuildsOf(characters, current)}
      guildLocked={!opened.isOwner}
      submitLabel="Enregistrer"
      cancelTo={page}
      pending={update.isPending}
      error={update.error}
      onSubmit={(input) =>
        update.mutate(changedFields(opened, input), { onSuccess: () => navigate(page) })
      }
    />
  );
}

/** N'envoyer que ce qui a changé préserve ce qu'un autre gestionnaire a modifié entre-temps. */
function changedFields(before: RaidInput, after: RaidInput): RaidPatch {
  const keys = Object.keys(after) as (keyof RaidInput)[];
  return Object.fromEntries(
    keys.filter((key) => after[key] !== before[key]).map((key) => [key, after[key]]),
  );
}
