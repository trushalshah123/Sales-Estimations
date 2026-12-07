'use client';

import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { EmptyState, ErrorNote, Field, Loading, NativeSelect, Pill, toneOf } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { api } from '@/lib/api';
import { ABSENCE_TYPE_LABEL, fmtDate, isoDay } from '@/lib/format';
import { useAction, useApi } from '@/lib/hooks';
import type { AbsenceDto, AbsenceType } from '@/lib/types';

const STATUS_LABEL = { REQUESTED: 'Requested', APPROVED: 'Approved', REJECTED: 'Rejected' } as const;

export default function AbsencePage() {
  const { data, error, loading, reload } = useApi<AbsenceDto[]>('/absences?mine=true');
  const { run, busy } = useAction();
  const [type, setType] = useState<AbsenceType>('VACATION');
  const [from, setFrom] = useState(isoDay());
  const [to, setTo] = useState(isoDay());
  const [note, setNote] = useState('');

  const invalid = !from || !to || to < from;

  const submit = async () => {
    const r = await run(() => api.post<AbsenceDto>('/absences', { type, from, to, ...(note.trim() ? { note: note.trim() } : {}) }), 'Request sent to the Operational Manager');
    if (r) {
      setNote('');
      void reload();
    }
  };

  return (
    <div className="space-y-5 p-4 pb-8">
      <div>
        <Link href="/app/time" className="mb-1 inline-flex items-center gap-1 text-sm text-moss"><ArrowLeft className="size-4" /> Time tracking</Link>
        <h1 className="text-xl font-semibold tracking-tight">Vacation &amp; absence</h1>
      </div>

      <section className="space-y-3 rounded-2xl border bg-card p-4">
        <h2 className="text-sm font-semibold text-muted-foreground">New request</h2>
        <Field label="Type">
          <NativeSelect className="h-12" value={type} onChange={(e) => setType(e.target.value as AbsenceType)}>
            {(Object.keys(ABSENCE_TYPE_LABEL) as AbsenceType[]).map((t) => <option key={t} value={t}>{ABSENCE_TYPE_LABEL[t]}</option>)}
          </NativeSelect>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="From"><Input type="date" className="h-12" value={from} onChange={(e) => { setFrom(e.target.value); if (to < e.target.value) setTo(e.target.value); }} /></Field>
          <Field label="To"><Input type="date" className="h-12" value={to} min={from} onChange={(e) => setTo(e.target.value)} /></Field>
        </div>
        {to < from && <p className="text-xs text-destructive">The end date must not be before the start date.</p>}
        <Field label="Note (optional)"><Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <Button className="h-14 w-full text-base" disabled={invalid || busy} onClick={submit}>Send request</Button>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold">My requests</h2>
        {loading && !data ? <Loading /> : error ? <ErrorNote message={error} onRetry={reload} /> : !data?.length ? (
          <EmptyState title="No absence requests yet" />
        ) : (
          data.map((a) => (
            <div key={a.id} className="rounded-2xl border bg-card p-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold">{ABSENCE_TYPE_LABEL[a.type]}</p>
                  <p className="text-sm tabular-nums text-muted-foreground">{fmtDate(a.from)} – {fmtDate(a.to)}</p>
                </div>
                <Pill tone={toneOf(a.status)}>{STATUS_LABEL[a.status]}</Pill>
              </div>
              {a.note && <p className="mt-1 text-sm text-muted-foreground">{a.note}</p>}
              {a.decidedBy && <p className="mt-1 text-xs text-muted-foreground">Decided by {a.decidedBy.name}</p>}
            </div>
          ))
        )}
      </section>
    </div>
  );
}
