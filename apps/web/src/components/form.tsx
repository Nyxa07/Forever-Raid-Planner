import { type ReactNode, useId } from 'react';

// 16 px sur téléphone : en dessous, iOS zoome sur le champ.
export const inputClass =
  'min-h-10 w-full min-w-0 rounded-md border border-line bg-raised px-3 text-base sm:text-sm';

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: le champ est passé en enfant
    <label className="block space-y-1.5">
      <span className="text-sm font-medium">{label}</span>
      {children}
    </label>
  );
}

/** Choix unique parmi quelques options, toutes visibles. */
export function ChoiceGroup<T extends string>({
  legend,
  options,
  value,
  onChange,
}: {
  legend: string;
  options: Record<T, ReactNode>;
  value: T | null;
  onChange: (value: T) => void;
}) {
  const name = useId();
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {(Object.entries(options) as [T, ReactNode][]).map(([option, label]) => (
          <label
            key={option}
            className="flex min-h-10 cursor-pointer items-center gap-2 rounded-md border border-line bg-raised px-3 text-sm has-checked:border-accent"
          >
            <input
              type="radio"
              name={name}
              required
              checked={option === value}
              onChange={() => onChange(option)}
              className="accent-accent"
            />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
