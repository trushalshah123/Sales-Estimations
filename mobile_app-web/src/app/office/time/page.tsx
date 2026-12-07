'use client';

import { Check, ChevronDown, ChevronLeft, ChevronRight, Clock, X } from 'lucide-react';
import { Fragment, useMemo, useState } from 'react';
import { AuditSourcePill, AuditTrail, auditBeforeAfter } from '@/components/office/audit';
import { FilterTabs, Panel } from '@/components/office/common';
import { EmptyState, ErrorNote, Loading, NativeSelect, PageHeader, Pill, toneOf } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api } from '@/lib/api';
import { fmtAgo, fmtDate, fmtDateTime, fmtMinutes, fmtTime, isoDay, TIME_TYPE_LABEL } from '@/lib/format';
import { useAction, useApi } from '@/lib/hooks';
import type { AdminTeam, AuditLogDto, CorrectionDto, WeekRow } from '@/lib/types';

type Tab = 'requests' | 'decided' | 'weekly' | 'audit';

export default function TimePage() {
  const [tab, setTab] = useState<Tab>('requests');
  const pending = useApi<CorrectionDto[]>('/time/corrections?status=REQUESTED');
  return (
    <div className="space-y-4">
      <PageHeader title="Time approvals" subtitle="Decide correction requests, approve weekly time sheets and review the audit log." />
      <FilterTabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'requests', label: 'Correction requests', count: pending.data?.length },
          { value: 'decided', label: 'Decided' },
          { value: 'weekly', label: 'Weekly time sheets' },
          { value: 'audit', label: 'Audit log' },
        ]}
      />
      {tab === 'requests' && <Requests q={pending} />}
      {tab === 'decided' && <Decided />}
      {tab === 'weekly' && <Weekly />}
      {tab === 'audit' && <AuditLog />}
    </div>
  );
}

const range = (s: string, e: string | null) => `${fmtDate(s)} ${fmtTime(s)} - ${e ? fmtTime(e) : 'open'}`;

function Requests({ q }: { q: ReturnType<typeof useApi<CorrectionDto[]>> }) {
  const { run, busy } = useAction();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const decide = async (c: CorrectionDto, approve: boolean) => {
    const r = await run(() => api.post(`/time/corrections/${c.id}/decision`, { approve, note: notes[c.id]?.trim() || undefined }), approve ? 'Correction approved' : 'Correction rejected');
    if (r !== undefined) void q.reload();
  };
  if (q.error) return <ErrorNote message={q.error} onRetry={q.reload} />;
  if (q.loading && !q.data) return <Loading />;
  if (!q.data?.length) return <EmptyState icon={<Clock className="size-6" />} title="No open correction requests" hint="Requests from Field Employees and Team Leaders appear here." />;
  return (
    <div className="grid gap-3 xl:grid-cols-2">
      {q.data.map((c) => (
        <div key={c.id} className="rounded-xl border bg-card p-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-semibold">{c.timeEntry.user.name}</div>
            <span className="text-xs text-muted-foreground">Requested {fmtAgo(c.createdAt)} by {c.requestedBy.name}</span>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg bg-muted/60 p-3 text-sm">
              <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Original entry</div>
              <div className="mt-1 tabular-nums">{range(c.timeEntry.start, c.timeEntry.end)}</div>
              <div>{TIME_TYPE_LABEL[c.timeEntry.type]}</div>
              <div className="text-muted-foreground">{c.timeEntry.project?.name ?? 'No project'}</div>
            </div>
            <div className="rounded-lg border border-warning/50 bg-warning/5 p-3 text-sm">
              <div className="text-xs font-medium uppercase tracking-wide text-warning">Requested</div>
              <div className="mt-1 tabular-nums">{range(c.newStart, c.newEnd)}</div>
              <div>{TIME_TYPE_LABEL[c.newType ?? c.timeEntry.type]}</div>
            </div>
          </div>
          <p className="mt-3 text-sm"><span className="font-medium">Reason:</span> {c.reason}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Input className="h-10 min-w-40 flex-1" placeholder="Note (optional)" value={notes[c.id] ?? ''} onChange={(e) => setNotes((p) => ({ ...p, [c.id]: e.target.value }))} />
            <Button className="h-10" disabled={busy} onClick={() => decide(c, true)}><Check /> Approve</Button>
            <Button variant="destructive" className="h-10" disabled={busy} onClick={() => decide(c, false)}><X /> Reject</Button>
          </div>
        </div>
      ))}
    </div>
  );
}

function Decided() {
  const a = useApi<CorrectionDto[]>('/time/corrections?status=APPROVED');
  const r = useApi<CorrectionDto[]>('/time/corrections?status=REJECTED');
  const [open, setOpen] = useState<string | null>(null);
  const [audit, setAudit] = useState<Record<string, AuditLogDto[]>>({});
  const rows = useMemo(() => [...(a.data ?? []), ...(r.data ?? [])].sort((x, y) => (y.decidedAt ?? y.createdAt).localeCompare(x.decidedAt ?? x.createdAt)), [a.data, r.data]);

  const toggle = async (c: CorrectionDto) => {
    if (open === c.id) return setOpen(null);
    setOpen(c.id);
    if (!audit[c.timeEntry.id]) {
      try {
        const items = await api.get<AuditLogDto[]>(`/time/entries/${c.timeEntry.id}/audit`);
        setAudit((p) => ({ ...p, [c.timeEntry.id]: items }));
      } catch {
        setAudit((p) => ({ ...p, [c.timeEntry.id]: [] }));
      }
    }
  };

  const err = a.error ?? r.error;
  if (err) return <ErrorNote message={err} onRetry={() => { void a.reload(); void r.reload(); }} />;
  if ((a.loading || r.loading) && !rows.length) return <Loading />;
  if (!rows.length) return <EmptyState icon={<Clock className="size-6" />} title="No decided corrections yet" />;
  return (
    <Panel>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-8" />
            <TableHead>Employee</TableHead>
            <TableHead>Original</TableHead>
            <TableHead>New</TableHead>
            <TableHead>Reason</TableHead>
            <TableHead>Decision</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((c) => (
            <Fragment key={c.id}>
              <TableRow className="cursor-pointer" onClick={() => toggle(c)}>
                <TableCell><ChevronDown className={`size-4 transition ${open === c.id ? 'rotate-180' : ''}`} /></TableCell>
                <TableCell className="font-medium">{c.timeEntry.user.name}</TableCell>
                <TableCell className="tabular-nums">{range(c.timeEntry.start, c.timeEntry.end)}<div className="text-xs text-muted-foreground">{TIME_TYPE_LABEL[c.timeEntry.type]}</div></TableCell>
                <TableCell className="tabular-nums">{range(c.newStart, c.newEnd)}<div className="text-xs text-muted-foreground">{TIME_TYPE_LABEL[c.newType ?? c.timeEntry.type]}</div></TableCell>
                <TableCell className="max-w-64 whitespace-normal">{c.reason}</TableCell>
                <TableCell>
                  <Pill tone={toneOf(c.status)}>{c.status === 'APPROVED' ? 'Approved' : 'Rejected'}</Pill>
                  <div className="text-xs text-muted-foreground">{c.decidedBy?.name}{c.decidedAt ? `, ${fmtDateTime(c.decidedAt)}` : ''}</div>
                </TableCell>
              </TableRow>
              {open === c.id && (
                <TableRow className="bg-muted/40 hover:bg-muted/40">
                  <TableCell />
                  <TableCell colSpan={5}>
                    <div className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">Audit trail</div>
                    {audit[c.timeEntry.id] ? <AuditTrail items={audit[c.timeEntry.id]} /> : <Loading />}
                  </TableCell>
                </TableRow>
              )}
            </Fragment>
          ))}
        </TableBody>
      </Table>
    </Panel>
  );
}

function mondayOf(d: Date) {
  const x = new Date(d);
  x.setHours(12, 0, 0, 0);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function Weekly() {
  const [week, setWeek] = useState(() => mondayOf(new Date()));
  const [teamId, setTeamId] = useState('');
  const [sel, setSel] = useState<string[]>([]);
  const weekStart = isoDay(week);
  const teams = useApi<AdminTeam[]>('/admin/teams');
  const { data, error, loading, reload } = useApi<WeekRow[]>(`/time/week?weekStart=${weekStart}${teamId ? `&teamId=${teamId}` : ''}`);
  const { run, busy } = useAction();
  const shift = (n: number) => {
    setWeek((w) => {
      const x = new Date(w);
      x.setDate(x.getDate() + n * 7);
      return x;
    });
    setSel([]);
  };
  const end = new Date(week);
  end.setDate(end.getDate() + 6);
  const approvable = (data ?? []).filter((r) => !r.approved);
  const approve = async () => {
    const r = await run(() => api.post<{ count: number }>('/time/week/approve', { weekStart, userIds: sel }), 'Weeks approved');
    if (r) {
      setSel([]);
      void reload();
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" className="size-10" onClick={() => shift(-1)} aria-label="Previous week"><ChevronLeft /></Button>
        <div className="min-w-48 text-center text-sm font-medium tabular-nums">{fmtDate(week)} - {fmtDate(end)}</div>
        <Button variant="outline" className="size-10" onClick={() => shift(1)} aria-label="Next week"><ChevronRight /></Button>
        <Button variant="ghost" className="h-10" onClick={() => { setWeek(mondayOf(new Date())); setSel([]); }}>This week</Button>
        <NativeSelect className="w-full sm:w-56" value={teamId} onChange={(e) => { setTeamId(e.target.value); setSel([]); }} aria-label="Team">
          <option value="">All teams</option>
          {teams.data?.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </NativeSelect>
        <Button className="ml-auto h-10" disabled={!sel.length || busy} onClick={approve}><Check /> Approve selected weeks ({sel.length})</Button>
      </div>
      {error && <ErrorNote message={error} onRetry={reload} />}
      {loading && !data && <Loading />}
      {data && !data.length && <EmptyState icon={<Clock className="size-6" />} title="No time recorded for this week" />}
      {data && data.length > 0 && (
        <Panel>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10">
                  <Checkbox
                    aria-label="Select all"
                    checked={approvable.length > 0 && sel.length === approvable.length}
                    onCheckedChange={(c) => setSel(c ? approvable.map((r) => r.user.id) : [])}
                  />
                </TableHead>
                <TableHead>Employee</TableHead>
                {DAYS.map((d, i) => {
                  const dd = new Date(week);
                  dd.setDate(dd.getDate() + i);
                  return <TableHead key={d} className="text-right">{d} <span className="text-xs font-normal text-muted-foreground">{dd.getDate()}</span></TableHead>;
                })}
                <TableHead className="text-right">Total / target</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.map((r) => (
                <TableRow key={r.user.id}>
                  <TableCell>
                    <Checkbox
                      aria-label={`Select ${r.user.name}`}
                      disabled={r.approved}
                      checked={sel.includes(r.user.id)}
                      onCheckedChange={(c) => setSel((p) => (c ? [...p, r.user.id] : p.filter((x) => x !== r.user.id)))}
                    />
                  </TableCell>
                  <TableCell>
                    <div className="font-medium">{r.user.name}</div>
                    {r.user.team && <div className="text-xs text-muted-foreground">{r.user.team.name}</div>}
                  </TableCell>
                  {DAYS.map((d, i) => {
                    const m = r.days[i]?.minutes ?? 0;
                    return <TableCell key={d} className={`text-right tabular-nums ${m ? '' : 'text-muted-foreground'}`}>{m ? fmtMinutes(m) : '-'}</TableCell>;
                  })}
                  <TableCell className="text-right tabular-nums">
                    <span className={r.totalMinutes < r.targetMinutes ? 'text-warning font-medium' : 'font-medium'}>{fmtMinutes(r.totalMinutes)}</span>
                    <span className="text-muted-foreground"> / {fmtMinutes(r.targetMinutes)}</span>
                  </TableCell>
                  <TableCell>{r.approved ? <Pill tone="green">Approved</Pill> : <Pill tone="orange">Open</Pill>}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Panel>
      )}
    </div>
  );
}

function AuditLog() {
  const { data, error, loading, reload } = useApi<AuditLogDto[]>('/audit?entity=TimeEntry');
  if (error) return <ErrorNote message={error} onRetry={reload} />;
  if (loading && !data) return <Loading />;
  if (!data?.length) return <EmptyState icon={<Clock className="size-6" />} title="No audit entries yet" />;
  return (
    <Panel>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>When</TableHead>
            <TableHead>Actor</TableHead>
            <TableHead>Action</TableHead>
            <TableHead>Before → after</TableHead>
            <TableHead>Source</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.map((a) => (
            <TableRow key={a.id}>
              <TableCell className="tabular-nums">{fmtDateTime(a.createdAt)}</TableCell>
              <TableCell>{a.actor?.name ?? 'System'}</TableCell>
              <TableCell>{a.action.toLowerCase().replace(/_/g, ' ')}</TableCell>
              <TableCell className="tabular-nums">{auditBeforeAfter(a)}</TableCell>
              <TableCell><AuditSourcePill source={a.source} /></TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Panel>
  );
}

