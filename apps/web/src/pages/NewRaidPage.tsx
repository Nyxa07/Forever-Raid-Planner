import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { RaidForm } from '../components/raid/RaidForm.tsx';
import { LoadState, PageTitle } from '../components/ui.tsx';
import { charactersQuery } from '../lib/characters.ts';
import { raidGuildsOf } from '../lib/guilds.ts';
import { raidApi, useRaidMutation } from '../lib/raids.ts';

export function NewRaidPage() {
  const navigate = useNavigate();
  const characters = useQuery(charactersQuery);
  const create = useRaidMutation(raidApi.create);
  if (!characters.data) return <LoadState query={characters} />;
  return (
    <>
      <PageTitle>Créer un raid</PageTitle>
      <RaidForm
        guilds={raidGuildsOf(characters.data)}
        submitLabel="Créer le raid"
        cancelTo="/"
        pending={create.isPending}
        error={create.error}
        onSubmit={(input) =>
          create.mutate(input, { onSuccess: (raid) => navigate(`/raids/${raid.id}`) })
        }
      />
    </>
  );
}
