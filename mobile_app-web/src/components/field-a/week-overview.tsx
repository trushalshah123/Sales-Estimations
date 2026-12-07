'use client';

import { Bar } from '@/components/field-a/bar';
import { fmtDay, fmtMinutes, isoDay } from '@/lib/format';
import type { TimeEntryDto } from '@/lib/types';
import { dayOfIso, weekDays } from './dates';

export function WeekOverview({ monday, entries, targetMinutes, now }: { monday: Date; entries: TimeEntryDto[]; targetMinutes: number; now: number }) {
  const days = weekDays(monday);
  const today = isoDay();
  const minutesOf = (e: TimeEntryDto) => (e.end ? e.minutes : Math.max(0, Math.round((now - new Date(e.start).getTime()) / 60000)));
  const rows = days.map((d) => {
    const list = entries.filter((e) => dayOfIso(e.start) === d);
    const productive = list.filter((e) => e.productive).reduce((s, e) => s + minutesOf(e), 0);
    const other = list.filter((e) => !e.productive).reduce((s, e) => s + minutesOf(e), 0);
    return { d, productive, other, total: productive + other };
  });
  const total = rows.reduce((s, r) => s + r.total, 0);
  const productiveTotal = rows.reduce((s, r) => s + r.productive, 0);
  const scale = Math.max(480, ...rows.map((r) => r.total));

  return (
    <div className="rounded-2xl border bg-card p-4">
      <div className="flex items-end justify-between">
        <div>
          <p className="text-2xl font-semibold tabular-nums">{fmtMinutes(total)}</p>
          <p className="text-xs text-muted-foreground tabular-nums">planned {fmtMinutes(targetMinutes)} · {fmtMinutes(productiveTotal)} productive</p>
        </div>
        <p className="text-sm font-medium tabular-nums">{targetMinutes ? Math.round((total / targetMinutes) * 100) : 0}%</p>
      </div>
      <Bar value={total} max={targetMinutes} className="mt-2" />
      <ul className="mt-4 space-y-2.5">
        {rows.map((r) => (
          <li key={r.d} className="grid grid-cols-[4.5rem_1fr_3.5rem] items-center gap-2 text-xs">
            <span className={r.d === today ? 'font-semibold text-primary' : 'text-muted-foreground'}>{fmtDay(r.d)}</span>
            <div className="flex h-3 overflow-hidden rounded-full bg-muted">
              <div className="h-full bg-primary" style={{ width: `${(r.productive / scale) * 100}%` }} />
              <div className="h-full bg-moss/50" style={{ width: `${(r.other / scale) * 100}%` }} />
            </div>
            <span className="text-right tabular-nums">{r.total ? fmtMinutes(r.total) : '–'}</span>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex gap-4 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-primary" /> Productive (work on site)</span>
        <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-moss/50" /> Non-productive</span>
      </div>
    </div>
  );
}
