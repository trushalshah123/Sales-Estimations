'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { addDays, mondayOf, weekDays } from '@/components/field-a/dates';
import { JobCard } from '@/components/field-a/job-card';
import { EmptyState, ErrorNote, Loading, Pill } from '@/components/shared';
import { fmtDay, isoDay } from '@/lib/format';
import { useApi } from '@/lib/hooks';
import type { JobSummary } from '@/lib/types';
import { cn } from '@/lib/utils';

export default function JobsPage() {
  const [mode, setMode] = useState<'day' | 'week'>('day');
  const [anchor, setAnchor] = useState(() => isoDay());
  const today = isoDay();

  const monday = useMemo(() => mondayOf(new Date(anchor + 'T12:00:00')), [anchor]);
  const days = useMemo(() => weekDays(monday), [monday]);
  const { data, error, loading, reload } = useApi<JobSummary[]>(`/jobs?from=${days[0]}&to=${days[6]}`);

  const byDay = (d: string) => (data ?? []).filter((j) => j.date.slice(0, 10) === d);
  const step = (dir: -1 | 1) => setAnchor(isoDay(addDays(new Date(anchor + 'T12:00:00'), dir * (mode === 'day' ? 1 : 7))));

  return (
    <div className="space-y-4 p-4 pb-8">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Daily work schedule</h1>
        <p className="text-sm text-muted-foreground">Your team&apos;s assignments</p>
      </div>

      <div className="grid grid-cols-2 rounded-xl bg-muted p-1" role="tablist">
        {(['day', 'week'] as const).map((m) => (
          <button key={m} role="tab" aria-selected={mode === m} onClick={() => setMode(m)} className={cn('h-11 rounded-lg text-sm font-semibold transition', mode === m ? 'bg-card shadow-sm text-primary' : 'text-muted-foreground')}>
            {m === 'day' ? 'Day' : 'Week'}
          </button>
        ))}
      </div>

      <div className="flex items-center justify-between gap-2">
        <button onClick={() => step(-1)} aria-label={mode === 'day' ? 'Previous day' : 'Previous week'} className="grid size-11 place-items-center rounded-xl border bg-card"><ChevronLeft className="size-5" /></button>
        <div className="text-center">
          <p className="font-semibold">{mode === 'day' ? fmtDay(anchor) : `${fmtDay(days[0])} – ${fmtDay(days[6])}`}</p>
          {(mode === 'day' ? anchor !== today : !days.includes(today)) && (
            <button className="text-xs font-medium text-moss underline" onClick={() => setAnchor(today)}>Back to today</button>
          )}
        </div>
        <button onClick={() => step(1)} aria-label={mode === 'day' ? 'Next day' : 'Next week'} className="grid size-11 place-items-center rounded-xl border bg-card"><ChevronRight className="size-5" /></button>
      </div>

      {loading && !data ? <Loading /> : error ? <ErrorNote message={error} onRetry={reload} /> : mode === 'day' ? (
        byDay(anchor).length ? (
          <div className="space-y-3">{byDay(anchor).map((j) => <JobCard key={j.id} job={j} />)}</div>
        ) : (
          <EmptyState title="No jobs on this day" hint="Use the arrows or switch to the week view to see upcoming assignments." />
        )
      ) : (
        <div className="space-y-5">
          {days.map((d) => {
            const list = byDay(d);
            const isToday = d === today;
            return (
              <section key={d}>
                <div className={cn('mb-2 flex items-center justify-between rounded-lg px-3 py-1.5', isToday ? 'bg-primary text-primary-foreground' : 'bg-muted')}>
                  <h2 className="text-sm font-semibold">{fmtDay(d)}</h2>
                  {isToday ? <Pill tone="green">Today</Pill> : <span className="text-xs text-muted-foreground">{list.length} job{list.length === 1 ? '' : 's'}</span>}
                </div>
                {list.length ? (
                  <div className="space-y-3">{list.map((j) => <JobCard key={j.id} job={j} compact />)}</div>
                ) : (
                  <p className="px-3 pb-1 text-sm text-muted-foreground">No assignments</p>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
