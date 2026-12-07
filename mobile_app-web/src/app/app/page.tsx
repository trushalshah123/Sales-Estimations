'use client';

import Link from 'next/link';
import { Bell, ClipboardList, Clock, Truck, Wrench } from 'lucide-react';
import { Bar } from '@/components/field-a/bar';
import { JobCard } from '@/components/field-a/job-card';
import { EmptyState, ErrorNote, Loading, Pill, toneOf } from '@/components/shared';
import { buttonVariants } from '@/components/ui/button';
import { useMe } from '@/lib/auth';
import { TIME_TYPE_LABEL, fmtAgo, fmtMinutes, fmtTime } from '@/lib/format';
import { useApi } from '@/lib/hooks';
import type { ChecklistDto, JobSummary, MyResources, NotificationDto, TimeStatusDto } from '@/lib/types';
import { cn } from '@/lib/utils';

export default function TodayPage() {
  const me = useMe();
  const leader = me.role === 'TEAM_LEADER';
  const time = useApi<TimeStatusDto>('/time/status');
  const jobs = useApi<JobSummary[]>('/jobs/today');
  const res = useApi<MyResources>('/me/resources');
  const notes = useApi<NotificationDto[]>('/notifications');
  const checklist = useApi<ChecklistDto>(leader ? '/checklists/today' : null);

  const unread = (notes.data ?? []).filter((n) => !n.readAt).slice(0, 3);
  const today = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <div className="space-y-5 p-4 pb-8">
      <div>
        <p className="text-sm text-muted-foreground">{today}</p>
        <h1 className="text-2xl font-semibold tracking-tight">Hello, {me.name.split(' ')[0]}</h1>
        <p className="text-sm text-muted-foreground">
          {me.role === 'TEAM_LEADER' ? 'Team Leader' : 'Field Employee'}
          {me.team && <> · {me.team.name}</>}
        </p>
      </div>

      {/* Working time */}
      <section className="rounded-2xl bg-primary p-4 text-primary-foreground shadow-sm">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-medium opacity-90"><Clock className="size-4" /> Working time</h2>
          {time.data?.active ? <Pill tone="green">Running</Pill> : <Pill tone="neutral">Not clocked in</Pill>}
        </div>
        {time.loading && !time.data ? (
          <p className="mt-3 text-sm opacity-80">Loading…</p>
        ) : time.error ? (
          <p className="mt-3 text-sm">{time.error}</p>
        ) : time.data ? (
          <>
            <p className="mt-2 text-lg font-semibold">
              {time.data.active ? `${TIME_TYPE_LABEL[time.data.active.type]} since ${fmtTime(time.data.active.start)}` : 'Clock in to start recording'}
            </p>
            {time.data.active?.project && <p className="text-sm opacity-80">{time.data.active.project.name}</p>}
            <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-xl bg-white/10 p-3">
                <p className="opacity-80">Today</p>
                <p className="text-lg font-semibold tabular-nums">{fmtMinutes(time.data.todayMinutes)}</p>
              </div>
              <div className="rounded-xl bg-white/10 p-3">
                <p className="opacity-80">This week</p>
                <p className="text-lg font-semibold tabular-nums">{fmtMinutes(time.data.weekMinutes)}</p>
                <p className="text-xs opacity-70 tabular-nums">of {fmtMinutes(time.data.weekTargetMinutes)}</p>
              </div>
            </div>
            <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-white/20">
              <div className="h-full rounded-full bg-sidebar-primary" style={{ width: `${Math.min(100, (time.data.weekMinutes / Math.max(1, time.data.weekTargetMinutes)) * 100)}%` }} />
            </div>
          </>
        ) : null}
        <Link href="/app/time" className={cn(buttonVariants({ variant: 'secondary' }), 'mt-4 h-12 w-full text-base')}>
          {time.data?.active ? 'Open time tracking' : 'Start time tracking'}
        </Link>
      </section>

      {/* Loading checklist (Team Leader) */}
      {leader && (
        <section className="rounded-2xl border bg-card p-4 shadow-xs">
          <h2 className="flex items-center gap-2 text-sm font-medium text-muted-foreground"><ClipboardList className="size-4" /> Loading checklist</h2>
          {checklist.loading && !checklist.data ? (
            <p className="mt-2 text-sm text-muted-foreground">Loading…</p>
          ) : checklist.error ? (
            <ErrorNote message={checklist.error} onRetry={checklist.reload} />
          ) : checklist.data ? (
            (() => {
              const c = checklist.data;
              const total = c.entries.length;
              const done = c.entries.filter((e) => e.status !== 'PENDING').length;
              const missing = c.entries.filter((e) => e.status === 'MISSING').length;
              return (
                <>
                  <div className="mt-2 flex items-center justify-between">
                    <p className="text-lg font-semibold tabular-nums">{done}/{total} confirmed</p>
                    <Pill tone={c.status === 'CONFIRMED' ? 'green' : 'orange'}>{c.status === 'CONFIRMED' ? 'Confirmed' : 'Open'}</Pill>
                  </div>
                  <Bar value={done} max={total} className="mt-2" />
                  <p className={cn('mt-2 text-sm', missing > 0 ? 'font-medium text-warning' : 'text-muted-foreground')}>
                    {missing > 0 ? `${missing} item${missing === 1 ? '' : 's'} missing – Office Staff notified` : 'No missing items'}
                  </p>
                </>
              );
            })()
          ) : null}
          <Link href="/app/checklist" className={cn(buttonVariants({ variant: 'outline' }), 'mt-3 h-12 w-full text-base')}>Open loading checklist</Link>
        </section>
      )}

      {/* Jobs */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">Today&apos;s jobs</h2>
          <Link href="/app/jobs" className="text-sm font-medium text-moss">Full schedule</Link>
        </div>
        {jobs.loading && !jobs.data ? <Loading /> : jobs.error ? <ErrorNote message={jobs.error} onRetry={jobs.reload} /> : !jobs.data?.length ? (
          <EmptyState title="No jobs today" hint="Check the daily work schedule for upcoming assignments." />
        ) : (
          jobs.data.map((j) => <JobCard key={j.id} job={j} />)
        )}
      </section>

      {/* Resources */}
      <section className="rounded-2xl border bg-card p-4 shadow-xs">
        <h2 className="text-sm font-medium text-muted-foreground">Assigned vehicles &amp; equipment</h2>
        {res.loading && !res.data ? <p className="mt-2 text-sm text-muted-foreground">Loading…</p> : res.error ? <ErrorNote message={res.error} onRetry={res.reload} /> : res.data ? (
          <div className="mt-3 space-y-3">
            {res.data.vehicles.length === 0 && res.data.equipment.length === 0 && <p className="text-sm text-muted-foreground">Nothing assigned to your team.</p>}
            {res.data.vehicles.map((v) => (
              <div key={v.id} className="flex items-center gap-3">
                <span className="grid size-10 place-items-center rounded-lg bg-accent text-accent-foreground"><Truck className="size-5" /></span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{v.name}</p>
                  <p className="text-xs text-muted-foreground">{v.type}</p>
                </div>
                <span className="rounded-md border bg-muted px-2 py-1 font-mono text-xs">{v.plate}</span>
              </div>
            ))}
            {res.data.equipment.map((e) => (
              <div key={e.id} className="flex items-center gap-3">
                <span className="grid size-10 place-items-center rounded-lg bg-muted text-muted-foreground"><Wrench className="size-5" /></span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{e.name}</p>
                  <p className="text-xs text-muted-foreground">{e.kind === 'MACHINE' ? 'Machine' : 'Tool'}{e.serial ? ` · ${e.serial}` : ''}</p>
                </div>
                <Pill tone={toneOf(e.status)}>{e.status.charAt(0) + e.status.slice(1).toLowerCase().replace('_', ' ')}</Pill>
              </div>
            ))}
          </div>
        ) : null}
      </section>

      {/* Notifications */}
      <section className="rounded-2xl border bg-card p-4 shadow-xs">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-medium text-muted-foreground"><Bell className="size-4" /> Unread notifications</h2>
          <Link href="/app/notifications" className="text-sm font-medium text-moss">View all</Link>
        </div>
        {notes.loading && !notes.data ? <p className="mt-2 text-sm text-muted-foreground">Loading…</p> : notes.error ? <ErrorNote message={notes.error} onRetry={notes.reload} /> : unread.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">You&apos;re all caught up.</p>
        ) : (
          <ul className="mt-2 divide-y">
            {unread.map((n) => (
              <li key={n.id}>
                <Link href={n.link ?? '/app/notifications'} className="block py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-medium">{n.title}</p>
                    {n.urgent && <Pill tone="orange">Urgent</Pill>}
                  </div>
                  <p className="line-clamp-2 text-sm text-muted-foreground">{n.body}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{fmtAgo(n.createdAt)}</p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
