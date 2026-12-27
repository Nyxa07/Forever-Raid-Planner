import { useState } from 'react';
import { Button } from './ui.tsx';

export function CopyButton({ label, text }: { label: string; text: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setState('copied');
      setTimeout(() => setState('idle'), 2000);
    } catch {
      setState('failed');
    }
  }

  return (
    <>
      <Button variant="secondary" disabled={!text} onClick={copy}>
        <span aria-live="polite">{state === 'copied' ? 'Copié' : label}</span>
      </Button>
      {state === 'failed' && (
        <div role="status" className="w-full space-y-1 text-sm">
          <p className="text-muted">Copie refusée par le navigateur. Sélectionne ce texte :</p>
          <p className="select-all whitespace-pre-wrap wrap-anywhere rounded-md bg-raised p-2">
            {text}
          </p>
        </div>
      )}
    </>
  );
}
