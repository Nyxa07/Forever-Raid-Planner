import type { Guild, RaidDetail, RaidInput, RaidPatch } from '@frp/shared';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { RaidForm } from '../components/raid/RaidForm.tsx';
import { LoadState, Notice, PageTitle } from '../components/ui.tsx';
import { charactersQuery } from '../lib/characters.ts';
import { guildsOf } from '../lib/guilds.ts';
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
        <EditForm raid={query.data} myGuilds={guildsOf(characters.data)} />
      ) : (
        <Notice>Seuls les gestionnaires du raid peuvent le modifier.</Notice>
      )}
    </>
  );
}

function EditForm({ raid, myGuilds }: { raid: RaidDetail; myGuilds: Guild[] }) {
  const navigate = useNavigate();
  const page = `/raids/${raid.id}`;
  const [opened] = useState(raid);
  const update = useRaidMutation((patch: RaidPatch) => raidApi.update(raid.id, patch));
  return (
    <RaidForm
      initial={opened}
      guilds={withCurrentGuild(myGuilds, opened)}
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

/** Un gestionnaire extérieur à la guilde du raid doit pouvoir garder ce choix. */
function withCurrentGuild(mine: Guild[], { guildId, guildName }: RaidDetail): Guild[] {
  if (guildId === null || mine.some((guild) => guild.id === guildId)) return mine;
  return [{ id: guildId, name: guildName ?? 'actuelle' }, ...mine];
}

/** N'envoyer que ce qui a changé préserve ce qu'un autre gestionnaire a modifié entre-temps. */
function changedFields(before: RaidInput, after: RaidInput): RaidPatch {
  const keys = Object.keys(after) as (keyof RaidInput)[];
  return Object.fromEntries(
    keys.filter((key) => after[key] !== before[key]).map((key) => [key, after[key]]),
  );
}
