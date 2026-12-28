import { LIMITS } from '@frp/shared';
import { useState } from 'react';
import { inputClass } from '../form.tsx';

/** Nom modifiable sur place, enregistré en quittant le champ ou avec Entrée. */
export function GroupName({
  name,
  onRename,
  onEditing,
}: {
  name: string;
  onRename: (name: string) => void;
  /** Vrai dès qu'une saisie n'est pas encore enregistrée. */
  onEditing: (editing: boolean) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);

  function commit() {
    if (draft !== null) onRename(draft);
    setDraft(null);
    onEditing(false);
  }

  return (
    <h2 className="min-w-0 flex-1 basis-16">
      <input
        aria-label="Nom du groupe"
        className={`${inputClass} min-h-8! border-transparent! bg-transparent! px-1! font-semibold hover:border-line!`}
        maxLength={LIMITS.groupName}
        value={draft ?? name}
        onChange={(e) => {
          setDraft(e.target.value);
          onEditing(true);
        }}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
        }}
      />
    </h2>
  );
}
