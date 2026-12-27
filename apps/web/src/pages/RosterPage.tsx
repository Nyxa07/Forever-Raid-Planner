import { LIMITS, type Roster } from '@frp/shared';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router';
import { Publication } from '../components/roster/Publication.tsx';
import { RosterBoard } from '../components/roster/RosterBoard.tsx';
import { SaveStatus } from '../components/roster/SaveStatus.tsx';
import { Button, buttonClass, LoadState, Notice, PageTitle } from '../components/ui.tsx';
import { raidQuery } from '../lib/raids.ts';
import { addGroup } from '../lib/roster.ts';
import { useRosterSaver } from '../lib/useRosterSaver.ts';

export function RosterPage() {
  const { id = '' } = useParams();
  const query = useQuery(raidQuery(id));
  const { state, draft, save, retry, leave } = useRosterSaver(id);
  const raid = query.data;
  if (!raid) return <LoadState query={query} />;

  const backLink = (
    <Link to={`/raids/${id}`} className={buttonClass('secondary')}>
      Retour au raid
    </Link>
  );
  if (!raid.isManager || !raid.roster) {
    return (
      <>
        <PageTitle action={backLink}>Groupes</PageTitle>
        <Notice>Seuls les gestionnaires du raid peuvent répartir les groupes.</Notice>
      </>
    );
  }

  const { version } = raid.roster;
  const roster = draft ?? raid.roster;
  const change = (next: Roster) => {
    if (next !== roster) save(next, version);
  };
  return (
    <>
      <PageTitle action={backLink}>Groupes : {raid.title}</PageTitle>
      <Publication raid={raid} saveStatus={state.status} />
      <div className="sticky top-0 z-10 my-4 flex flex-wrap items-center justify-between gap-3 border-b border-line bg-ink py-3">
        <SaveStatus state={state} onRetry={retry} onLeave={leave} />
        <Button
          variant="secondary"
          disabled={roster.groups.length >= LIMITS.groups}
          onClick={() => change(addGroup(roster))}
        >
          Ajouter un groupe
        </Button>
      </div>
      <RosterBoard raid={raid} roster={roster} onChange={change} />
    </>
  );
}
