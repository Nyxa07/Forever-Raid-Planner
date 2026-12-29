import { type GuildDetail, LIMITS } from '@frp/shared';
import { type FormEvent, useState } from 'react';
import { useLinkDiscord, useUnlinkDiscord } from '../../lib/guilds.ts';
import { ConfirmButton } from '../ConfirmButton.tsx';
import { Field, inputClass } from '../form.tsx';
import { Button, Card, Notice } from '../ui.tsx';

/** Relie la guilde au channel Discord où ses raids sont annoncés. */
export function GuildDiscord({ guild }: { guild: GuildDetail }) {
  const { hasDiscord } = guild;
  const [url, setUrl] = useState('');
  const link = useLinkDiscord(guild.id);
  const unlink = useUnlinkDiscord(guild.id);
  const pending = link.isPending || unlink.isPending;
  const error = link.error ?? unlink.error;

  function submit(event: FormEvent) {
    event.preventDefault();
    unlink.reset();
    link.mutate(url, { onSuccess: () => setUrl('') });
  }

  return (
    <Card className="space-y-4">
      <h2 className="text-lg font-semibold">Discord</h2>
      <p role="status" className="text-sm">
        {hasDiscord
          ? "La guilde est reliée à un channel Discord : les gestionnaires d'un de ses raids peuvent l'y annoncer, puis relancer les joueurs."
          : "Relie un channel Discord pour que les gestionnaires d'un raid de la guilde puissent l'y annoncer, puis relancer les joueurs."}
      </p>
      <form onSubmit={submit} className="space-y-4">
        <Field label={hasDiscord ? 'Relier un autre channel' : 'Adresse du webhook'}>
          <input
            type="url"
            className={inputClass}
            required
            maxLength={LIMITS.webhookUrl}
            autoComplete="off"
            placeholder="https://discord.com/api/webhooks/…"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
        </Field>
        <p className="text-sm text-muted">
          Un webhook se crée sur Discord, dans les paramètres du serveur, rubrique Intégrations.
          Choisis un channel textuel, pas un forum. Son adresse suffit pour y publier : garde-la
          secrète. Elle ne sera plus affichée ici.
        </p>
        {error && <Notice tone="error">{error.message}</Notice>}
        <div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={pending}>
            {link.isPending ? 'Vérification…' : 'Relier'}
          </Button>
          {hasDiscord && (
            <ConfirmButton
              label="Ne plus relier Discord"
              question="Ne plus relier la guilde à Discord ? Ses raids ne pourront plus y être annoncés. Les messages déjà publiés y resteront."
              confirmLabel="Oui, ne plus relier"
              disabled={pending}
              onConfirm={() => {
                link.reset();
                unlink.mutate();
              }}
            />
          )}
        </div>
      </form>
    </Card>
  );
}
