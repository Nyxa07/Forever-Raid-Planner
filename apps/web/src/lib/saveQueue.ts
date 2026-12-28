/** `draft` est l'état à afficher tant que le serveur ne l'a pas enregistré. */
export type SaveState<T> =
  | { status: 'saved' }
  | { status: 'saving'; draft: T }
  | { status: 'failed'; draft: T; message: string }
  /** La valeur a changé ailleurs : la nôtre est abandonnée. */
  | { status: 'conflict' };

export interface SaveQueueOptions<T> {
  /** Enregistre une valeur issue de `version` et rend la nouvelle version. */
  send: (value: T, version: number) => Promise<number>;
  isConflict: (error: unknown) => boolean;
  onChange: (state: SaveState<T>) => void;
}

/** Un seul envoi à la fois, puis le dernier état demandé pendant ce temps. */
export function createSaveQueue<T extends object>(options: SaveQueueOptions<T>) {
  const { send, isConflict, onChange } = options;
  let draft: T | null = null;
  let version = 0;
  let sending = false;
  /** Dernier envoi : vrai s'il a tout enregistré. */
  let last = Promise.resolve(true);

  async function flush(): Promise<boolean> {
    sending = true;
    try {
      while (draft) {
        const sent: T = draft;
        onChange({ status: 'saving', draft: sent });
        version = await send(sent, version);
        if (draft === sent) draft = null;
      }
      onChange({ status: 'saved' });
      return true;
    } catch (error) {
      if (isConflict(error)) {
        draft = null;
        onChange({ status: 'conflict' });
      } else if (draft) {
        onChange({ status: 'failed', draft, message: (error as Error).message });
      }
      return false;
    } finally {
      sending = false;
    }
  }

  return {
    push(value: T, displayedVersion: number) {
      // Tant qu'un brouillon existe, il découle de la version déjà connue : prendre celle d'un
      // rechargement en arrière-plan écraserait sans prévenir le changement de quelqu'un d'autre.
      if (!draft) version = displayedVersion;
      draft = value;
      if (sending) onChange({ status: 'saving', draft });
      else last = flush();
    },
    retry() {
      if (draft && !sending) last = flush();
    },
    /** Attend l'envoi en cours ; vrai si tout est enregistré. Un conflit déjà annoncé est oublié. */
    async settled(): Promise<boolean> {
      if (sending) return last;
      if (draft) return false;
      onChange({ status: 'saved' });
      return true;
    },
  };
}
