import { type ComponentProps, useRef, useState } from 'react';
import { Button } from './ui.tsx';

/** Bouton qui demande confirmation juste en dessous, dans la page. */
export function ConfirmButton({
  label,
  question,
  confirmLabel,
  variant = 'danger',
  disabled,
  onConfirm,
}: {
  label: string;
  question: string;
  confirmLabel: string;
  variant?: ComponentProps<typeof Button>['variant'];
  disabled?: boolean;
  onConfirm: () => void;
}) {
  const [asking, setAsking] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);

  function close() {
    setAsking(false);
    trigger.current?.focus();
  }

  return (
    <>
      <Button
        ref={trigger}
        variant={variant}
        disabled={disabled}
        aria-expanded={asking}
        onClick={() => setAsking(!asking)}
      >
        {label}
      </Button>
      {asking && (
        <div className="w-full space-y-3 rounded-md border border-line bg-raised p-3 text-sm">
          <p role="alert">{question}</p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant={variant}
              disabled={disabled}
              onClick={() => {
                close();
                onConfirm();
              }}
            >
              {confirmLabel}
            </Button>
            <Button variant="secondary" onClick={close}>
              Non, revenir
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
