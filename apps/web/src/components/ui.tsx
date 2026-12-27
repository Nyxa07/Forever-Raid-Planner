import { CLASS_COLORS } from '@frp/shared';
import type { ComponentProps, ReactNode } from 'react';

const VARIANTS = {
  primary: 'bg-accent text-ink hover:brightness-110',
  secondary: 'border border-line bg-raised hover:border-muted',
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
      <h1 className="text-2xl font-semibold">{children}</h1>
      {action}
    </div>
  );
}

/** Nom d'un personnage dans la couleur de sa classe, comme en jeu. */
export function ClassName({ classId, children }: { classId: number; children: ReactNode }) {
  return (
    <span className="font-medium" style={{ color: CLASS_COLORS[classId] }}>
      {children}
    </span>
  );
}
