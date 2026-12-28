import type { Roster } from '@frp/shared';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router';
import { CopyButton } from '../components/CopyButton.tsx';
import { GuildOnly } from '../components/raid/GuildOnly.tsx';
import { Publication } from '../components/roster/Publication.tsx';
import { RosterBoard } from '../components/roster/RosterBoard.tsx';
import { SaveStatus } from '../components/roster/SaveStatus.tsx';
import { buttonClass, LoadState, Notice, PageTitle } from '../components/ui.tsx';
import { isGuildOnly, raidQuery } from '../lib/raids.ts';
import { inviteList, membersOf } from '../lib/roster.ts';
import { useRosterSaver } from '../lib/useRosterSaver.ts';

export function RosterPage() {
  const { id = '' } = useParams();
  const query = useQuery(raidQuery(id));
  const { state, draft, save, retry, leave, setEditing } = useRosterSaver(id);
  const raid = query.data;
  if (isGuildOnly(query.error)) return <GuildOnly raidId={id} message={query.error.message} />;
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
  const placed = roster.groups.flatMap((group) => membersOf(raid.signups, group.signupIds));
  const nameless = placed.filter((signup) => !signup.character);
  const change = (next: Roster) => {
    if (next !== roster) save(next, version);
  };
  return (
    <>
      <PageTitle action={backLink}>Groupes : {raid.title}</PageTitle>
      <Publication raid={raid} saveStatus={state.status} />
      <div className="sticky top-0 z-10 my-4 flex flex-wrap items-center justify-between gap-3 border-b border-line bg-ink py-3">
        <SaveStatus state={state} onRetry={retry} onLeave={leave} />
        <CopyButton label="Copier les noms" text={inviteList(placed)} />
        {nameless.length > 0 && (
          <p className="w-full text-sm text-muted wrap-anywhere">
            Personnage inconnu, à inviter à la main :{' '}
            {nameless.map((signup) => signup.playerName).join(', ')}
          </p>
        )}
      </div>
      <p className="mb-3 text-sm text-muted">
        Glisse un joueur dans un groupe, ou clique dessus pour choisir sa place.
      </p>
      <RosterBoard raid={raid} roster={roster} onChange={change} onEditing={setEditing} />
    </>
  );
}
