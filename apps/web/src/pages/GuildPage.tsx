import type { Guild } from '@frp/shared';
import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { generatePath, Link, useLocation, useNavigate, useParams } from 'react-router';
import { inputClass } from '../components/form.tsx';
import { GuildActivity } from '../components/guild/GuildActivity.tsx';
import { GuildDiscord } from '../components/guild/GuildDiscord.tsx';
import { GuildMembers } from '../components/guild/GuildMembers.tsx';
import { GuildSettingsForm } from '../components/guild/GuildSettingsForm.tsx';
import { Redirect } from '../components/Redirect.tsx';
import { type Tab, Tabs } from '../components/Tabs.tsx';
import { buttonClass, LoadState, Notice, PageTitle } from '../components/ui.tsx';
import { loginUrl } from '../lib/api.ts';
import { guildsQuery, guildToOpen, rememberGuild } from '../lib/guilds.ts';

export function GuildPage() {
  const { id } = useParams();
  const query = useQuery(guildsQuery);
  const guild = query.data?.find((guild) => String(guild.id) === id);
  useEffect(() => {
    if (guild) rememberGuild(guild);
  }, [guild]);

  if (!query.data) {
    return (
      <>
        <PageTitle>Guilde</PageTitle>
        <LoadState query={query} />
      </>
    );
  }
  if (query.data.length === 0) return <NoGuild />;
  if (!id) return <Redirect to={`/guilde/${guildToOpen(query.data)?.id}`} />;
  if (!guild) return <UnknownGuild />;

  const tabs: Tab[] = [
    { path: '', label: 'Membres', content: <GuildMembers guild={guild} /> },
    { path: 'activite', label: 'Activité', content: <GuildActivity guild={guild} /> },
  ];
  if (guild.canConfigure) {
    tabs.push({
      path: 'reglages',
      label: 'Réglages',
      content: (
        <div className="space-y-4">
          <GuildSettingsForm guild={guild} />
          <GuildDiscord guild={guild} />
        </div>
      ),
    });
  }
  return (
    <>
      <GuildTitle guild={guild} guilds={query.data} />
      <Tabs
        // Une autre guilde repart de zéro : ni la recherche, ni la fiche ouverte n'y ont de sens.
        key={guild.id}
        label="Rubriques de la guilde"
        page={`/guilde/${guild.id}`}
        tabs={tabs}
      />
    </>
  );
}

/** Nom de la guilde ou, pour un joueur qui en a plusieurs, le choix de celle à montrer. */
function GuildTitle({ guild, guilds }: { guild: Guild; guilds: Guild[] }) {
  const { tab } = useParams();
  const navigate = useNavigate();
  // Sur le même onglet : si cette guilde ne l'a pas, `Tabs` ramène au premier.
  const open = (id: string) => navigate(generatePath('/guilde/:id/:tab?', { id, tab }));
  if (guilds.length === 1) return <PageTitle>{guild.name}</PageTitle>;
  return (
    <div className="mb-5 flex items-center gap-3">
      <h1 className="text-2xl font-semibold">Guilde</h1>
      <select
        aria-label="Guilde affichée"
        value={guild.id}
        onChange={(event) => open(event.target.value)}
        className={`${inputClass} sm:w-auto`}
      >
        {guilds.map(({ id, name }) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
    </div>
  );
}

function NoGuild() {
  return (
    <>
      <PageTitle>Guilde</PageTitle>
      <Notice>
        <p className="mb-3">
          Aucun de tes personnages n'est dans une guilde. Si tu viens d'en rejoindre une, déconnecte
          ton personnage en jeu, puis actualise.
        </p>
        <a href={loginUrl('/guilde')} className={buttonClass('secondary')}>
          Actualiser depuis Battle.net
        </a>
      </Notice>
    </>
  );
}

/** Le même message dans les deux cas : seuls ses membres savent si une guilde est sur l'app. */
function UnknownGuild() {
  const { pathname } = useLocation();
  return (
    <>
      <PageTitle>Guilde</PageTitle>
      <Notice>
        <p className="mb-3">
          Cette guilde n'existe pas, ou aucun de tes personnages n'en fait partie. Si tu viens de la
          rejoindre, déconnecte ton personnage en jeu, puis actualise.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link to="/guilde" className={buttonClass('secondary')}>
            Voir ma guilde
          </Link>
          <a href={loginUrl(pathname)} className={buttonClass('secondary')}>
            Actualiser depuis Battle.net
          </a>
        </div>
      </Notice>
    </>
  );
}
