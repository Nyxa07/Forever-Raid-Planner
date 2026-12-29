import type { UseQueryResult } from '@tanstack/react-query';
import type { ComponentProps, ReactNode } from 'react';
import { classColor } from '../lib/colors.ts';

const VARIANTS = {
  primary: 'bg-accent text-ink hover:brightness-110',
  secondary: 'border border-line bg-raised text-text hover:border-muted',
  danger: 'border border-danger/50 text-danger hover:bg-danger/10',
};

export function buttonClass(variant: keyof typeof VARIANTS = 'primary') {
  return `inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-md px-4 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${VARIANTS[variant]}`;
}

export function Button({
  variant,
  className = '',
  ...props
}: ComponentProps<'button'> & { variant?: keyof typeof VARIANTS }) {
  return <button type="button" className={`${buttonClass(variant)} ${className}`} {...props} />;
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-lg border border-line bg-surface p-4 sm:p-5 ${className}`}>
      {children}
    </section>
  );
}

export function Notice({
  tone = 'info',
  children,
}: {
  tone?: 'info' | 'error';
  children: ReactNode;
}) {
  const color = tone === 'error' ? 'border-danger/50 text-danger' : 'border-line text-muted';
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`rounded-md border p-3 text-sm ${color}`}
    >
      {children}
    </div>
  );
}

export function PageTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <h1 className="min-w-0 text-2xl font-semibold wrap-anywhere">{children}</h1>
      {action}
    </div>
  );
}

const BADGES = {
  neutral: 'border-line text-muted',
  accent: 'border-accent/50 text-accent',
  ok: 'border-ok/50 text-ok',
  danger: 'border-danger/50 text-danger',
};

export function Badge({
  tone = 'neutral',
  children,
}: {
  tone?: keyof typeof BADGES;
  children: ReactNode;
}) {
  return (
    <span className={`shrink-0 rounded border px-1.5 py-0.5 text-xs font-medium ${BADGES[tone]}`}>
      {children}
    </span>
  );
}

/** À afficher tant qu'une requête n'a pas de données : chargement, ou erreur avec nouvel essai. */
export function LoadState({ query }: { query: UseQueryResult }) {
  if (!query.isError) return <p className="text-muted">Chargement…</p>;
  return (
    <Notice tone="error">
      <p className="mb-3">{query.error.message}</p>
      <Button variant="secondary" disabled={query.isFetching} onClick={() => query.refetch()}>
        Réessayer
      </Button>
    </Notice>
  );
}

/** Nom d'un personnage dans la couleur de sa classe, comme en jeu. */
export function ClassName({ classId, children }: { classId: number; children: ReactNode }) {
  return (
    <span className="font-medium" style={{ color: classColor(classId) }}>
      {children}
    </span>
  );
}

/** Vers le bas ; à tourner selon ce qu'il annonce. */
export function Chevron({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden="true"
      className={`size-4 shrink-0 fill-none stroke-muted/60 stroke-2 ${className}`}
    >
      <path d="m4 6 4 4 4-4" />
    </svg>
  );
}
