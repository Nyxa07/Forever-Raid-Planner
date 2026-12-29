import type { GuildDetail } from '@frp/shared';
import { type FormEvent, useState } from 'react';
import { rankChoices, rankName, ranksOf, useSaveSettings } from '../../lib/guilds.ts';
import { Field, inputClass } from '../form.tsx';
import { Button, Card, ClassName, Notice } from '../ui.tsx';

/** Au-delà, un rang se reconnaît déjà : inutile de dérouler toute la guilde. */
const MAX_NAMES = 8;

export function GuildSettingsForm({ guild }: { guild: GuildDetail }) {
  const { members, myRank } = guild;
  const [settings, setSettings] = useState(guild.settings);
  const save = useSaveSettings(guild.id);
  // Chaque choix crée d'autres réglages : ceux enregistrés ne sont alors plus ceux affichés.
  const isSaved = save.isSuccess && save.variables === settings;

  function submit(event: FormEvent) {
    event.preventDefault();
    save.mutate(settings);
  }

  return (
    <Card>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid items-end gap-4 sm:grid-cols-2">
          <Field label="Qui peut créer un raid de guilde ?">
            <select
              className={inputClass}
              value={settings.raidRank ?? ''}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  raidRank: e.target.value === '' ? null : Number(e.target.value),
                })
              }
            >
              {rankChoices(members, guild.settings.raidRank).map(({ rank, label }) => (
                <option key={rank} value={rank}>
                  {label}
                </option>
              ))}
              <option value="">Toute la guilde</option>
            </select>
          </Field>
          <Field label="Qui peut changer ces réglages et devenir propriétaire d'un raid existant ?">
            <select
              className={inputClass}
              value={settings.settingsRank}
              onChange={(e) => setSettings({ ...settings, settingsRank: Number(e.target.value) })}
            >
              {rankChoices(members, guild.settings.settingsRank, myRank ?? 0).map(
                ({ rank, label }) => (
                  <option key={rank} value={rank}>
                    {label}
                  </option>
                ),
              )}
            </select>
          </Field>
        </div>
        <p className="text-sm text-muted">
          Un raid déjà créé reste géré par son propriétaire, même s'il perd ce droit. Chacun peut
          toujours créer un raid ouvert par lien, hors de la guilde.
        </p>
        <Ranks members={members} />
        {save.isError && <Notice tone="error">{save.error.message}</Notice>}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? 'Enregistrement…' : 'Enregistrer'}
          </Button>
          <p role="status" className="text-sm text-muted">
            {isSaved && 'Réglages enregistrés'}
          </p>
        </div>
      </form>
    </Card>
  );
}

function Ranks({ members }: Pick<GuildDetail, 'members'>) {
  return (
    <div className="space-y-2 text-sm">
      <p className="font-medium">Rangs de la guilde</p>
      <p className="text-muted">
        Blizzard ne donne que leur numéro : le rang 1 est celui juste sous le GM.
      </p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        {ranksOf(members).map(({ rank, holders }) => {
          const hidden = holders.length - MAX_NAMES;
          return (
            <div key={rank} className="contents">
              <dt className="text-muted">
                {rankName(rank)} ({holders.length})
              </dt>
              <dd className="min-w-0 wrap-anywhere">
                {holders.slice(0, MAX_NAMES).map(({ id, classId, fullName }, index) => (
                  <span key={id}>
                    {index > 0 && ', '}
                    <ClassName classId={classId}>{fullName}</ClassName>
                  </span>
                ))}
                {hidden > 0 && ` et ${hidden} ${hidden > 1 ? 'autres' : 'autre'}`}
              </dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}
