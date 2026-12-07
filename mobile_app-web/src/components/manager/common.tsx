'use client';

import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import type { Overrun } from '@/lib/types';

export function Section({ title, subtitle, actions, children, className }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn('rounded-xl border bg-card p-4 shadow-xs sm:p-5', className)}>
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-base font-semibold tracking-tight">{title}</h2>
          {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}

export function SegTabs<T extends string>({ tabs, value, onChange }: { tabs: { value: T; label: string; count?: number }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div role="tablist" className="mb-4 flex max-w-full gap-1 overflow-x-auto rounded-lg bg-muted p-1">
      {tabs.map((t) => (
        <button
          key={t.value}
          role="tab"
          aria-selected={value === t.value}
          onClick={() => onChange(t.value)}
          className={cn('inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md px-3 text-sm font-medium transition', value === t.value ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground')}
        >
          {t.label}
          {t.count !== undefined && <span className="rounded-full bg-background/70 px-1.5 text-xs tabular-nums">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

export const TH = 'whitespace-nowrap px-3 py-2 text-left text-xs font-medium uppercase tracking-wide text-muted-foreground';
export const TD = 'px-3 py-2.5 align-middle';
export const TABLE_WRAP = 'overflow-x-auto rounded-lg border';

const FILL: Record<Overrun, string> = { OK: 'bg-success', LIKELY: 'bg-warning', EXCEEDED: 'bg-destructive' };

/** Horizontal planned vs actual vs forecast bar. 100% = planned hours; markers at 90% and 100%. */
export function HoursBar({ planned, actual, forecast, status = 'OK', slim }: { planned: number; actual: number; forecast?: number; status?: Overrun; slim?: boolean }) {
  const f = forecast ?? actual;
  const max = Math.max(planned * 1.15, f * 1.05, actual, 0.1);
  const pct = (v: number) => `${Math.min(100, (v / max) * 100)}%`;
  return (
    <div className={cn('relative w-full rounded-full bg-muted', slim ? 'h-2' : 'h-4')} role="img" aria-label={`Planned ${planned} h, actual ${actual} h, forecast ${f} h`}>
      <div className="absolute inset-y-0 left-0 rounded-full bg-foreground/15" style={{ width: pct(f) }} title={`Forecast ${f} h`} />
      <div className={cn('absolute inset-y-0 left-0 rounded-full', FILL[status])} style={{ width: pct(actual) }} title={`Actual ${actual} h`} />
      <div className="absolute -inset-y-0.5 w-px bg-warning" style={{ left: pct(planned * 0.9) }} title="90% of planned" />
      <div className="absolute -inset-y-1 w-0.5 bg-foreground" style={{ left: pct(planned) }} title="100% of planned" />
    </div>
  );
}

export function MiniProgress({ value, className }: { value: number; className?: string }) {
  return (
    <div className={cn('h-2 w-full min-w-16 overflow-hidden rounded-full bg-muted', className)}>
      <div className="h-full rounded-full bg-moss" style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

export const OVERRUN_LABEL = { OK: 'On track', LIKELY: 'Likely exceeded', EXCEEDED: 'Exceeded' } as const;
