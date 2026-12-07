'use client';

import { useState } from 'react';
import { Field, NativeSelect } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { api } from '@/lib/api';
import { TIME_TYPE_LABEL, fmtDate } from '@/lib/format';
import { useAction } from '@/lib/hooks';
import type { CorrectionDto, TimeEntryDto, TimeType } from '@/lib/types';
import { dayOfIso, timeOfDay, toIso } from './dates';

export function CorrectionDialog({ entry, onClose, onDone }: { entry: TimeEntryDto | null; onClose: () => void; onDone: () => void }) {
  return (
    <Dialog open={!!entry} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>{entry && <CorrectionForm key={entry.id} entry={entry} onClose={onClose} onDone={onDone} />}</DialogContent>
    </Dialog>
  );
}

function CorrectionForm({ entry, onClose, onDone }: { entry: TimeEntryDto; onClose: () => void; onDone: () => void }) {
  const day = dayOfIso(entry.start);
  const [start, setStart] = useState(timeOfDay(entry.start));
  const [end, setEnd] = useState(entry.end ? timeOfDay(entry.end) : '');
  const [type, setType] = useState<TimeType>(entry.type);
  const [reason, setReason] = useState('');
  const { run, busy } = useAction();

  const invalid = !start || !end || end <= start || reason.trim().length < 3;

  const submit = async () => {
    const r = await run(
      () => api.post<CorrectionDto>(`/time/entries/${entry.id}/corrections`, {
        newStart: toIso(day, start),
        newEnd: toIso(day, end),
        ...(type !== entry.type ? { newType: type } : {}),
        reason: reason.trim(),
      }),
      'Correction requested – Office Staff will review it',
    );
    if (r) {
      onDone();
      onClose();
    }
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>Request correction</DialogTitle>
        <DialogDescription>
          {TIME_TYPE_LABEL[entry.type]} on {fmtDate(day)}. The recorded time is not changed until Office Staff approves.
        </DialogDescription>
      </DialogHeader>
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <Field label="New start"><Input type="time" className="h-11" value={start} onChange={(e) => setStart(e.target.value)} /></Field>
          <Field label="New end"><Input type="time" className="h-11" value={end} onChange={(e) => setEnd(e.target.value)} /></Field>
        </div>
        {end && start && end <= start && <p className="text-xs text-destructive">End must be after start.</p>}
        <Field label="Time type">
          <NativeSelect className="h-11" value={type} onChange={(e) => setType(e.target.value as TimeType)}>
            {(Object.keys(TIME_TYPE_LABEL) as TimeType[]).map((t) => <option key={t} value={t}>{TIME_TYPE_LABEL[t]}</option>)}
          </NativeSelect>
        </Field>
        <Field label="Reason">
          <Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Forgot to switch from Loading to Travel" />
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" className="h-12" onClick={onClose}>Cancel</Button>
          <Button className="h-12" disabled={invalid || busy} onClick={submit}>Send request</Button>
        </div>
      </div>
    </>
  );
}
