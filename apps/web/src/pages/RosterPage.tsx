import type { RaidDetail } from '@frp/shared';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router';
import { CopyButton } from '../components/CopyButton.tsx';
import { GuildOnly } from '../components/raid/GuildOnly.tsx';
import { ProposalActions, ProposalNotice } from '../components/roster/Proposal.tsx';
import { Publication } from '../components/roster/Publication.tsx';
import { RosterBoard } from '../components/roster/RosterBoard.tsx';
import { SaveStatus } from '../components/roster/SaveStatus.tsx';
import { Button, buttonClass, LoadState, Notice, PageTitle } from '../components/ui.tsx';
import { isGuildOnly, raidQuery } from '../lib/raids.ts';
import { canComplete, inviteList, membersOf } from '../lib/roster.ts';
import { useRosterEditor } from '../lib/useRosterEditor.ts';

export function RosterPage() {
  const { id = '' } = useParams();
  const query = useQuery(raidQuery(id));
  const raid = query.data;
  if (isGuildOnly(query.error)) return <GuildOnly raidId={id} message={query.error.message} />;
  if (!raid) return <LoadState query={query} />;

  const { isManager, roster } = raid;
  const canEdit = isManager && roster !== null;
  return (
    <>
      <PageTitle
        action={
          <Link to={`/raids/${id}`} className={buttonClass('secondary')}>
            Retour au raid
          </Link>
        }
      >
        {canEdit ? `Groupes : ${raid.title}` : 'Groupes'}
      </PageTitle>
      {canEdit ? (
        <RosterEditor key={id} raid={raid} saved={roster} />
      ) : (
        <Notice>Seuls les gestionnaires du raid peuvent répartir les groupes.</Notice>
      )}
    </>
  );
}

function RosterEditor({
  raid,
  saved,
}: {
  raid: RaidDetail;
  saved: NonNullable<RaidDetail['roster']>;
}) {
  const editor = useRosterEditor(raid.id, saved);
  const { roster, state, proposal } = editor;
  const placed = roster.groups.flatMap((group) => membersOf(raid.signups, group.signupIds));
  const nameless = placed.filter((signup) => !signup.character);
  return (
    <>
      {proposal ? (
        <ProposalNotice proposal={proposal} published={raid.rosterPublished} />
      ) : (
        <Publication raid={raid} saveStatus={state.status} />
      )}
      <div className="sticky top-0 z-10 my-4 flex flex-wrap items-center justify-between gap-3 border-b border-line bg-ink py-3">
        {proposal ? (
          <ProposalActions
            leaving={editor.leave !== null}
            onKeep={editor.keep}
            onDiscard={editor.discard}
          />
        ) : (
          <>
            <SaveStatus state={state} onRetry={editor.retry} onLeave={editor.leave} />
            <CopyButton label="Copier les noms" text={inviteList(placed)} />
          </>
        )}
        {nameless.length > 0 && (
          <p className="w-full text-sm text-muted wrap-anywhere">
            Personnage inconnu, à inviter à la main :{' '}
            {nameless.map((signup) => signup.playerName).join(', ')}
          </p>
        )}
      </div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <p className="min-w-0 flex-1 basis-60 text-sm text-muted">
          Glisse un joueur dans un groupe, ou clique dessus pour choisir sa place.
        </p>
        {!proposal && (
          <Button
            variant="secondary"
            disabled={editor.isProposing || state.status === 'failed' || !canComplete(roster, raid)}
            onClick={editor.propose}
          >
            Proposer une répartition
          </Button>
        )}
        {editor.proposalError && (
          <div className="w-full">
            <Notice tone="error">{editor.proposalError.message}</Notice>
          </div>
        )}
      </div>
      <RosterBoard
        raid={raid}
        roster={roster}
        onChange={editor.change}
        onEditing={editor.setEditing}
      />
    </>
  );
}
