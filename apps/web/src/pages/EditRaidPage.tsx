import type { RaidDetail, RaidInput, RaidPatch } from '@frp/shared';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { RaidForm } from '../components/raid/RaidForm.tsx';
import { LoadState, Notice, PageTitle } from '../components/ui.tsx';
import { api } from '../lib/api.ts';
import { raidQuery, useRaidMutation } from '../lib/raids.ts';

export function EditRaidPage() {
  const { id = '' } = useParams();
  const query = useQuery(raidQuery(id));
  if (!query.data) return <LoadState query={query} />;
  return (
    <>
      <PageTitle>Modifier le raid</PageTitle>
      {query.data.isManager ? (
        <EditForm raid={query.data} />
      ) : (
        <Notice>Seuls les gestionnaires du raid peuvent le modifier.</Notice>
      )}
    </>
  );
}

function EditForm({ raid }: { raid: RaidDetail }) {
  const navigate = useNavigate();
  const page = `/raids/${raid.id}`;
  const [opened] = useState(raid);
  const update = useRaidMutation((patch: RaidPatch) => api<RaidDetail>(page, 'PATCH', patch));
  return (
    <RaidForm
      initial={opened}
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
