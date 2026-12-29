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

/** ISO UTC → jour de Paris. Il s'écrit « 2027-01-13 », et se compare donc comme du texte. */
export const parisDay = (iso: string) => toParisInput(iso).slice(0, 10);

/** ISO UTC → heure de Paris, « 20:30 ». */
export const parisTime = (iso: string) => toParisInput(iso).slice(11, 16);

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

export const addDays = (day: string, count: number) =>
  new Date(Date.parse(day) + count * 86_400_000).toISOString().slice(0, 10);

/**
 * ISO UTC → le mercredi qui ouvre la semaine, à Paris : c'est le jour où les verrouillages de raid se
 * réinitialisent.
 */
export function raidWeekStart(iso: string): string {
  const day = parisDay(iso);
  return addDays(day, -((new Date(day).getUTCDay() + 4) % 7));
}

/** Semaines que couvre un bilan d'activité, celle en cours comprise. */
export const ACTIVITY_WEEKS = 8;

/**
 * Noyau régulier d'une guilde : les joueurs inscrits présents au moins `needed` des `counted` dernières
 * semaines où elle a eu un raid, même plus anciennes que le bilan.
 */
export const CORE_WEEKS = { counted: 4, needed: 3 };

/** Le premier du mois s'écrit « 1er » ; `Intl` écrit « 1 ». */
export const withFirst = (date: string) => date.replace(/(?<!\d)1(?!\d)/g, '1er');

export function formatParis(iso: string): string {
  return withFirst(long.format(new Date(iso)));
}
