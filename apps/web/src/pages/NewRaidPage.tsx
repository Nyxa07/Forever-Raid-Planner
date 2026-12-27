import type { RaidDetail, RaidInput } from '@frp/shared';
import { useNavigate } from 'react-router';
import { RaidForm } from '../components/raid/RaidForm.tsx';
import { PageTitle } from '../components/ui.tsx';
import { api } from '../lib/api.ts';
import { useRaidMutation } from '../lib/raids.ts';

export function NewRaidPage() {
  const navigate = useNavigate();
  const create = useRaidMutation((input: RaidInput) => api<RaidDetail>('/raids', 'POST', input));
  return (
    <>
      <PageTitle>Créer un raid</PageTitle>
      <RaidForm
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
