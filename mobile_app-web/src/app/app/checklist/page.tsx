'use client';

import { Check, ClipboardList, Lock, X } from 'lucide-react';
import { useState } from 'react';
import { Bar } from '@/components/field-a/bar';
import { EmptyState, ErrorNote, Loading, Pill, toneOf } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api';
import { useMe } from '@/lib/auth';
import { CHECKLIST_CATEGORY_LABEL, fmtQty, fmtDateTime } from '@/lib/format';
import { useAction, useApi } from '@/lib/hooks';
import type { ChecklistCategory, ChecklistDto, ChecklistEntry } from '@/lib/types';
import { cn } from '@/lib/utils';

export default function ChecklistPage() {
  const me = useMe();
  const leader = me.role === 'TEAM_LEADER';
  const { data, error, loading, reload, setData } = useApi<ChecklistDto>('/checklists/today');
  const { run, busy } = useAction();
  const [noteFor, setNoteFor] = useState<string | null>(null);
  const [note, setNote] = useState('');

  if (loading && !data) return <Loading />;
  if (error || !data) return <div className="p-4"><ErrorNote message={error ?? 'Could not load'} onRetry={reload} /></div>;

  const confirmed = data.status === 'CONFIRMED';
  const total = data.entries.length;
  const done = data.entries.filter((e) => e.status !== 'PENDING').length;
  const pending = total - done;
  const missing = data.entries.filter((e) => e.status === 'MISSING').length;
  const editable = leader && !confirmed;

  const patch = (next: ChecklistEntry) => setData({ ...data, entries: data.entries.map((e) => (e.id === next.id ? { ...e, ...next } : e)) });

  const setStatus = async (e: ChecklistEntry, status: 'AVAILABLE' | 'MISSING', noteText?: string) => {
    const r = await run(
      () => api.patch<ChecklistEntry>(`/checklists/entries/${e.id}`, { status, ...(noteText ? { note: noteText } : {}) }),
      status === 'MISSING' ? 'Office has been notified' : undefined,
    );
    if (r) {
      patch({ ...e, status: r.status ?? status, note: r.note ?? noteText ?? null });
      setNoteFor(null);
      setNote('');
    }
  };

  const confirm = async () => {
    const r = await run(() => api.post<ChecklistDto>(`/checklists/${data.id}/confirm`), 'Loading checklist confirmed');
    if (r) setData(r);
  };

  const groups = new Map<ChecklistCategory, ChecklistEntry[]>();
  for (const e of data.entries) groups.set(e.category, [...(groups.get(e.category) ?? []), e]);

  return (
    <div className="space-y-4 p-4 pb-32">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Loading checklist</h1>
        <p className="text-sm text-muted-foreground">{data.team.name} · generated from today&apos;s jobs</p>
      </div>

      {!leader && <div className="flex items-center gap-2 rounded-lg border bg-muted px-3 py-2 text-sm text-muted-foreground"><Lock className="size-4" /> Read-only. Only the Team Leader confirms the checklist.</div>}

      {confirmed && (
        <div className="flex items-start gap-2 rounded-xl border border-[#b9dcc6] bg-[#e3f1e8] px-3 py-3 text-sm text-[#1f6b43]">
          <Check className="mt-0.5 size-5 shrink-0" />
          <div>
            <p className="font-semibold">Checklist confirmed</p>
            <p>{data.confirmedBy?.name}{data.confirmedAt ? ` · ${fmtDateTime(data.confirmedAt)}` : ''}</p>
          </div>
        </div>
      )}

      {total === 0 ? (
        <EmptyState icon={<ClipboardList className="size-8" />} title="No jobs today" hint="The loading checklist is generated from the jobs scheduled for your team today." />
      ) : (
        <>
          <div className="rounded-2xl border bg-card p-4">
            <div className="flex items-center justify-between">
              <p className="text-lg font-semibold tabular-nums">{done}/{total} confirmed</p>
              {missing > 0 ? <Pill tone="orange">{missing} missing</Pill> : <Pill tone={confirmed ? 'green' : 'neutral'}>{confirmed ? 'Confirmed' : 'Open'}</Pill>}
            </div>
            <Bar value={done} max={total} tone={missing > 0 ? 'warning' : 'primary'} className="mt-2" />
          </div>

          {[...groups.entries()].map(([cat, entries]) => (
            <section key={cat} className="space-y-2">
              <h2 className="px-1 text-sm font-semibold text-muted-foreground">{CHECKLIST_CATEGORY_LABEL[cat]}</h2>
              {entries.map((e) => (
                <div key={e.id} className={cn('rounded-2xl border bg-card p-3', e.status === 'MISSING' && 'border-destructive/40 bg-[#fdf3f1]', e.status === 'AVAILABLE' && 'border-[#b9dcc6]')}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium leading-snug">{e.name}</p>
                      {e.job && <p className="truncate text-xs text-muted-foreground">{e.job.projectName}</p>}
                    </div>
                    <span className="shrink-0 rounded-lg bg-muted px-2 py-1 text-sm font-semibold tabular-nums">{fmtQty(e.quantity, e.unit)}</span>
                  </div>
                  {editable ? (
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <button
                        disabled={busy}
                        onClick={() => setStatus(e, 'AVAILABLE')}
                        className={cn('flex h-12 items-center justify-center gap-1.5 rounded-xl border-2 text-sm font-semibold transition', e.status === 'AVAILABLE' ? 'border-success bg-success text-white' : 'border-input bg-card hover:bg-muted')}
                      >
                        <Check className="size-4" /> Available
                      </button>
                      <button
                        disabled={busy}
                        onClick={() => { setNoteFor(e.id); setNote(e.note ?? ''); }}
                        className={cn('flex h-12 items-center justify-center gap-1.5 rounded-xl border-2 text-sm font-semibold transition', e.status === 'MISSING' ? 'border-destructive bg-destructive text-white' : 'border-input bg-card hover:bg-muted')}
                      >
                        <X className="size-4" /> Missing
                      </button>
                    </div>
                  ) : (
                    <div className="mt-2"><Pill tone={toneOf(e.status)}>{e.status === 'PENDING' ? 'Not yet confirmed' : e.status === 'AVAILABLE' ? 'Available' : 'Missing'}</Pill></div>
                  )}
                  {e.status === 'MISSING' && e.note && noteFor !== e.id && <p className="mt-2 text-sm text-destructive">Note: {e.note}</p>}
                  {noteFor === e.id && (
                    <div className="mt-3 space-y-2">
                      <Input autoFocus value={note} onChange={(ev) => setNote(ev.target.value)} placeholder="Note for the office (optional)" className="h-11" />
                      <div className="grid grid-cols-2 gap-2">
                        <Button variant="outline" className="h-11" onClick={() => setNoteFor(null)}>Cancel</Button>
                        <Button className="h-11 bg-destructive text-white hover:bg-destructive/90" disabled={busy} onClick={() => setStatus(e, 'MISSING', note.trim() || undefined)}>Report missing</Button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </section>
          ))}
        </>
      )}

      {leader && !confirmed && total > 0 && (
        <div className="sticky bottom-3 z-10 rounded-2xl border bg-card/95 p-3 shadow-lg backdrop-blur">
          {pending > 0 && <p className="mb-2 text-center text-xs text-muted-foreground">{pending} item{pending === 1 ? '' : 's'} still to confirm</p>}
          <Button className="h-14 w-full text-base" disabled={pending > 0 || busy} onClick={confirm}>Confirm checklist</Button>
        </div>
      )}
    </div>
  );
}
