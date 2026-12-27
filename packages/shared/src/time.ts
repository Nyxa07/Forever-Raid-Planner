/** Toutes les heures sont affichées et saisies en heure de Paris, quel que soit le navigateur. */
export const TIME_ZONE = 'Europe/Paris';

const parts = new Intl.DateTimeFormat('sv-SE', {
  timeZone: TIME_ZONE,
  dateStyle: 'short',
  timeStyle: 'short',
});

/** ISO UTC → valeur d'un `<input type="datetime-local">` en heure de Paris. */
export function toParisInput(iso: string): string {
  return parts.format(new Date(iso)).replace(' ', 'T');
}

/** Valeur d'un `<input type="datetime-local">` en heure de Paris → ISO UTC. */
export function fromParisInput(local: string): string {
  const asUtc = Date.parse(`${local}Z`);
  // Le décalage dépend de l'instant cherché : la seconde passe corrige les bords de changement d'heure.
  let instant = asUtc;
  for (let i = 0; i < 2; i++) {
    const offset = Date.parse(`${toParisInput(new Date(instant).toISOString())}Z`) - instant;
    instant = asUtc - offset;
  }
  return new Date(instant).toISOString();
}

const long = new Intl.DateTimeFormat('fr-FR', {
  timeZone: TIME_ZONE,
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  hour: '2-digit',
  minute: '2-digit',
});

export function formatParis(iso: string): string {
  return long.format(new Date(iso)).replace(' 1 ', ' 1er ');
}
