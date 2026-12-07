'use client';

import Link from 'next/link';
import { CalendarDays, ChevronRight, Pencil, Square, Users } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { addDays, mondayOf } from '@/components/field-a/dates';
import { CorrectionDialog } from '@/components/field-a/correction-dialog';
import { WeekOverview } from '@/components/field-a/week-overview';
import { EmptyState, ErrorNote, Field, Loading, NativeSelect, Pill, toneOf } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { api } from '@/lib/api';
import { useMe } from '@/lib/auth';
import { TIME_TYPE_LABEL, fmtMinutes, fmtTime, isoDay } from '@/lib/format';
import { useAction, useApi } from '@/lib/hooks';
import type { JobSummary, TimeEntryDto, TimeStatusDto, TimeType } from '@/lib/types';
import { cn } from '@/lib/utils';

const TYPES = Object.keys(TIME_TYPE_LABEL) as TimeType[];
const pad = (n: number) => String(n).padStart(2, '0');
const clock = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
};

export default function TimePage() {
  const me = useMe();
  const leader = me.role === 'TEAM_LEADER';
  const today = isoDay();
  const monday = useMemo(() => mondayOf(), []);
  const sunday = isoDay(addDays(monday, 6));

  const status = useApi<TimeStatusDto>('/time/status');
  const jobs = useApi<JobSummary[]>('/jobs/today');
  const todayEntries = useApi<TimeEntryDto[]>(`/time/entries?from=${today}&to=${today}`);
  const weekEntries = useApi<TimeEntryDto[]>(`/time/entries?from=${isoDay(monday)}&to=${sunday}`);
  const { run, busy } = useAction();

  const [type, setType] = useState<TimeType>('WORK');
  const [jobId, setJobId] = useState('');
  const [posId, setPosId] = useState('');
  const [team, setTeam] = useState(true);
  const [correct, setCorrect] = useState<TimeEntryDto | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const reloadAll = () => {
    void status.reload();
    void todayEntries.reload();
    void weekEntries.reload();
  };

  const job = jobs.data?.find((j) => j.id === jobId);
  const active = status.data?.active ?? null;
  const useTeam = leader && team;

  const start = async () => {
    const body = { type, ...(jobId ? { jobId } : {}), ...(posId ? { servicePositionId: posId } : {}) };
    const r = await run(
      () => (useTeam ? api.post('/time/team/switch', body) : api.post('/time/clock-in', body)),
      useTeam ? `Team time started: ${TIME_TYPE_LABEL[type]}` : `${TIME_TYPE_LABEL[type]} started`,
    );
    if (r) reloadAll();
  };
  const stop = async () => {
    const r = await run(() => (useTeam ? api.post('/time/team/stop') : api.post('/time/clock-out')), useTeam ? 'Team time stopped' : 'Time stopped');
    if (r !== undefined) reloadAll();
  };

  if (status.loading && !status.data) return <Loading />;
  if (status.error) return <div className="p-4"><ErrorNote message={status.error} onRetry={status.reload} /></div>;

  return (
    <div className="space-y-5 p-4 pb-8">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Time tracking</h1>
          <p className="text-sm text-muted-foreground tabular-nums">
            Today {fmtMinutes(status.data?.todayMinutes ?? 0)} · Week {fmtMinutes(status.data?.weekMinutes ?? 0)}
          </p>
        </div>
        <Link href="/app/time/absence" className="inline-flex h-11 items-center gap-1.5 rounded-xl border bg-card px-3 text-sm font-medium">
          <CalendarDays className="size-4" /> Absence
        </Link>
      </div>

      {/* Clock card */}
      <section className={cn('rounded-2xl p-5 shadow-sm', active ? 'bg-primary text-primary-foreground' : 'border bg-card')}>
        {active ? (
          <>
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium opacity-90">{TIME_TYPE_LABEL[active.type]}</p>
              <span className="flex items-center gap-1.5 text-xs"><span className="size-2 animate-pulse rounded-full bg-sidebar-primary" /> Running</span>
            </div>
            <p className="my-2 text-5xl font-semibold tabular-nums tracking-tight" aria-live="off">{clock(now - new Date(active.start).getTime())}</p>
            <p className="text-sm opacity-80">since {fmtTime(active.start)}{active.source === 'TEAM' ? ' · team booking' : ''}</p>
            {active.project && <p className="mt-1 text-sm font-medium">{active.project.name}{active.servicePosition ? ` · ${active.servicePosition.posNo} ${active.servicePosition.title}` : ''}</p>}
            <Button variant="secondary" className="mt-4 h-14 w-full text-base font-semibold" disabled={busy} onClick={stop}>
              <Square className="size-5" /> {useTeam ? 'Stop team time' : 'Stop'}
            </Button>
          </>
        ) : (
          <>
            <p className="text-sm font-medium text-muted-foreground">Not clocked in</p>
            <p className="my-1 text-4xl font-semibold tabular-nums text-muted-foreground/60">00:00:00</p>
            <p className="text-sm text-muted-foreground">Choose a time type below to start.</p>
          </>
        )}
      </section>

      {/* Start / switch */}
      <section className="space-y-3 rounded-2xl border bg-card p-4">
        <h2 className="text-sm font-semibold text-muted-foreground">{active ? 'Switch to' : 'Start'}</h2>
        <div className="grid grid-cols-2 gap-2">
          {TYPES.map((t) => (
            <button
              key={t}
              onClick={() => setType(t)}
              aria-pressed={type === t}
              className={cn('min-h-12 rounded-xl border-2 px-2 py-2 text-sm font-semibold leading-tight transition', type === t ? 'border-primary bg-primary text-primary-foreground' : 'border-input bg-card hover:bg-muted', t === 'WORK' && 'col-span-2')}
            >
              {TIME_TYPE_LABEL[t]}
            </button>
          ))}
        </div>
        <Field label="Job">
          <NativeSelect className="h-12" value={jobId} onChange={(e) => { setJobId(e.target.value); setPosId(''); }}>
            <option value="">No job</option>
            {(jobs.data ?? []).map((j) => <option key={j.id} value={j.id}>{j.startTime} · {j.project.name}</option>)}
          </NativeSelect>
        </Field>
        {job && (
          <Field label="Service position">
            <NativeSelect className="h-12" value={posId} onChange={(e) => setPosId(e.target.value)}>
              <option value="">No service position</option>
              {job.positions.map((p) => <option key={p.servicePositionId} value={p.servicePositionId}>{p.posNo} · {p.title}</option>)}
            </NativeSelect>
          </Field>
        )}
        {leader && (
          <label className="flex min-h-12 items-center justify-between gap-3 rounded-xl bg-accent/60 px-3">
            <span className="flex items-center gap-2 text-sm font-medium"><Users className="size-4" /> Book for whole team</span>
            <Switch checked={team} onCheckedChange={setTeam} />
          </label>
        )}
        <Button className="h-14 w-full text-base" disabled={busy} onClick={start}>
          {active ? 'Switch' : 'Start'}: {TIME_TYPE_LABEL[type]}{useTeam ? ' (team)' : ''}
        </Button>
      </section>

      {/* Today's entries */}
      <section className="space-y-2">
        <h2 className="text-base font-semibold">Today&apos;s entries</h2>
        {todayEntries.loading && !todayEntries.data ? <Loading /> : todayEntries.error ? <ErrorNote message={todayEntries.error} onRetry={todayEntries.reload} /> : !todayEntries.data?.length ? (
          <EmptyState title="No entries yet today" />
        ) : (
          [...todayEntries.data].sort((a, b) => b.start.localeCompare(a.start)).map((e) => (
            <div key={e.id} className="rounded-2xl border bg-card p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold tabular-nums">
                    {fmtTime(e.start)} – {e.end ? fmtTime(e.end) : 'now'}
                    <span className="ml-2 text-sm font-normal text-muted-foreground">{fmtMinutes(e.end ? e.minutes : Math.round((now - new Date(e.start).getTime()) / 60000))}</span>
                  </p>
                  <p className="text-sm">{TIME_TYPE_LABEL[e.type]}</p>
                  {(e.project || e.servicePosition) && (
                    <p className="truncate text-xs text-muted-foreground">{e.project?.name}{e.servicePosition ? ` · ${e.servicePosition.posNo} ${e.servicePosition.title}` : ''}</p>
                  )}
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  {e.source === 'TEAM' && <Pill tone="moss">Team</Pill>}
                  {e.status === 'CORRECTION_PENDING' && <Pill tone={toneOf(e.status)}>Correction pending</Pill>}
                  {e.status === 'APPROVED' && <Pill tone="green">Approved</Pill>}
                </div>
              </div>
              {e.end && e.status !== 'CORRECTION_PENDING' && (
                <button onClick={() => setCorrect(e)} className="mt-2 flex h-11 w-full items-center justify-center gap-1.5 rounded-xl border text-sm font-medium hover:bg-muted">
                  <Pencil className="size-4" /> Request correction
                </button>
              )}
            </div>
          ))
        )}
      </section>

      {/* Week overview */}
      <section className="space-y-2">
        <h2 className="text-base font-semibold">Week overview</h2>
        {weekEntries.loading && !weekEntries.data ? <Loading /> : weekEntries.error ? <ErrorNote message={weekEntries.error} onRetry={weekEntries.reload} /> : (
          <WeekOverview monday={monday} entries={weekEntries.data ?? []} targetMinutes={status.data?.weekTargetMinutes ?? 0} now={now} />
        )}
      </section>

      <Link href="/app/time/absence" className="flex h-14 items-center justify-between rounded-2xl border bg-card px-4 text-sm font-medium">
        <span className="flex items-center gap-2"><CalendarDays className="size-5 text-moss" /> Request vacation / absence</span>
        <ChevronRight className="size-5 text-muted-foreground" />
      </Link>

      <CorrectionDialog entry={correct} onClose={() => setCorrect(null)} onDone={reloadAll} />
    </div>
  );
}
