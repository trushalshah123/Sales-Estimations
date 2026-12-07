'use client';

import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Card section with a heading used across the field-b screens. */
export function Section({ title, hint, children, className, tone }: { title: ReactNode; hint?: ReactNode; children: ReactNode; className?: string; tone?: 'warning' }) {
  return (
    <section className={cn('rounded-2xl border bg-card p-4 shadow-xs', tone === 'warning' && 'border-warning/60 bg-[#fff8ef]', className)}>
      <h2 className="text-sm font-semibold text-foreground">{title}</h2>
      {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
      <div className="mt-3 space-y-3">{children}</div>
    </section>
  );
}

export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="mb-2 inline-flex min-h-11 items-center gap-1 text-sm font-medium text-moss">
      <ChevronLeft className="size-4" /> {label}
    </Link>
  );
}

/** Large on/off switch row (>=44px). */
export function ToggleRow({ checked, onChange, label, hint, tone, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string; tone?: 'warning'; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border px-3 py-2 text-left transition disabled:opacity-50',
        checked ? (tone === 'warning' ? 'border-warning bg-[#fdecd9]' : 'border-primary bg-accent') : 'bg-card',
      )}
    >
      <span>
        <span className="block text-sm font-medium">{label}</span>
        {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
      </span>
      <span className={cn('relative h-6 w-11 shrink-0 rounded-full transition', checked ? (tone === 'warning' ? 'bg-warning' : 'bg-primary') : 'bg-input')}>
        <span className={cn('absolute top-0.5 size-5 rounded-full bg-white shadow transition-all', checked ? 'left-[22px]' : 'left-0.5')} />
      </span>
    </button>
  );
}

/** Segmented choice buttons. */
export function Segmented<T extends string>({ value, onChange, options, disabled }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; disabled?: boolean }) {
  return (
    <div className="grid auto-cols-fr grid-flow-col gap-1 rounded-xl bg-muted p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          disabled={disabled}
          onClick={() => onChange(o.value)}
          className={cn('min-h-10 rounded-lg px-2 text-sm font-medium transition', value === o.value ? 'bg-card shadow-sm' : 'text-muted-foreground')}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export const inputCls = 'h-11 text-base';
