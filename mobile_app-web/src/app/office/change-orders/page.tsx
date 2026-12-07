'use client';

import { Check, ClipboardCheck, Mail, PenLine, ShieldAlert, X } from 'lucide-react';
import { useState } from 'react';
import { FilterTabs, Panel, TextBlock } from '@/components/office/common';
import { AttachmentGrid, EmptyState, ErrorNote, Field, Loading, PageHeader, Pill, SignaturePad, toneOf } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { api } from '@/lib/api';
import { ADDITIONAL_CATEGORY_LABEL, ADDITIONAL_STATUS_LABEL, fmtDate, fmtDateTime, fmtHours } from '@/lib/format';
import { useAction, useApi } from '@/lib/hooks';
import type { AdditionalWorkDto, AdditionalWorkStatus } from '@/lib/types';
import { cn } from '@/lib/utils';

type Filter = 'ALL' | AdditionalWorkStatus;

export default function ChangeOrdersPage() {
  const [filter, setFilter] = useState<Filter>('ALL');
  const { data, error, loading, reload } = useApi<AdditionalWorkDto[]>(`/additional-work${filter === 'ALL' ? '' : `?status=${filter}`}`);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = data?.find((d) => d.id === selectedId) ?? null;

  return (
    <div className="space-y-4">
      <PageHeader title="Change orders" subtitle="Additional work reported from the field. It is only billable once the customer has approved." />
      <FilterTabs
        value={filter}
        onChange={setFilter}
        tabs={[
          { value: 'ALL', label: 'All' },
          { value: 'REPORTED', label: 'Reported' },
          { value: 'REQUEST_PREPARED', label: 'Prepared' },
          { value: 'SENT_TO_CUSTOMER', label: 'Sent to customer' },
          { value: 'CUSTOMER_APPROVED', label: 'Approved' },
          { value: 'REJECTED', label: 'Rejected' },
        ]}
      />
      {error && <ErrorNote message={error} onRetry={reload} />}
      {loading && !data && <Loading />}
      {data && !data.length && <EmptyState icon={<ClipboardCheck className="size-6" />} title="No change orders here" />}
      {data && data.length > 0 && (
        <Panel>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Number</TableHead>
                <TableHead>Project</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Reported by</TableHead>
                <TableHead>Reported</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.map((a) => (
                <TableRow key={a.id} className="cursor-pointer" onClick={() => setSelectedId(a.id)}>
                  <TableCell className="font-medium text-primary">{a.number}</TableCell>
                  <TableCell>{a.project.name}<div className="text-xs text-muted-foreground">{a.project.customerName}</div></TableCell>
                  <TableCell>{ADDITIONAL_CATEGORY_LABEL[a.category]}</TableCell>
                  <TableCell>{a.reportedBy.name}</TableCell>
                  <TableCell className="tabular-nums">{fmtDate(a.createdAt)}</TableCell>
                  <TableCell><Pill tone={toneOf(a.status)}>{ADDITIONAL_STATUS_LABEL[a.status]}</Pill></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Panel>
      )}

      <Sheet open={!!selected} onOpenChange={(o) => !o && setSelectedId(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
          {selected && <Detail key={selected.id} a={selected} onChanged={reload} />}
        </SheetContent>
      </Sheet>
    </div>
  );
}

const STEPS: { status: AdditionalWorkStatus; label: string }[] = [
  { status: 'REPORTED', label: 'Reported' },
  { status: 'REQUEST_PREPARED', label: 'Change-order request prepared' },
  { status: 'SENT_TO_CUSTOMER', label: 'Sent to customer' },
];

function Timeline({ a }: { a: AdditionalWorkDto }) {
  const order: AdditionalWorkStatus[] = ['REPORTED', 'REQUEST_PREPARED', 'SENT_TO_CUSTOMER', 'CUSTOMER_APPROVED'];
  const idx = a.status === 'REJECTED' ? 2 : order.indexOf(a.status);
  const last = a.status === 'REJECTED' ? { label: 'Rejected', tone: 'bad' } : { label: 'Customer approved', tone: 'ok' };
  const steps = [...STEPS.map((s) => s.label), last.label];
  return (
    <ol className="space-y-0">
      {steps.map((label, i) => {
        const done = i <= idx || (i === 3 && (a.status === 'CUSTOMER_APPROVED' || a.status === 'REJECTED'));
        const bad = i === 3 && a.status === 'REJECTED';
        return (
          <li key={label} className="flex gap-3">
            <div className="flex flex-col items-center">
              <span className={cn('grid size-6 place-items-center rounded-full border text-xs', bad ? 'border-destructive bg-destructive text-white' : done ? 'border-primary bg-primary text-primary-foreground' : 'bg-card text-muted-foreground')}>
                {bad ? <X className="size-3.5" /> : done ? <Check className="size-3.5" /> : i + 1}
              </span>
              {i < steps.length - 1 && <span className={cn('h-5 w-px', done && i < idx ? 'bg-primary' : 'bg-border')} />}
            </div>
            <div className={cn('pb-4 text-sm', done ? 'font-medium' : 'text-muted-foreground')}>
              {label}
              {i === 0 && <div className="text-xs font-normal text-muted-foreground">{fmtDateTime(a.createdAt)} by {a.reportedBy.name}</div>}
              {i === 3 && a.customerDecisionAt && <div className="text-xs font-normal text-muted-foreground">{fmtDateTime(a.customerDecisionAt)}{a.customerApprovedBy ? `, ${a.customerApprovedBy}` : ''}</div>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function Detail({ a, onChanged }: { a: AdditionalWorkDto; onChanged: () => void }) {
  const { run, busy } = useAction();
  const [prepare, setPrepare] = useState(false);
  const [decide, setDecide] = useState(false);
  const closed = a.status === 'CUSTOMER_APPROVED' || a.status === 'REJECTED';

  const send = async () => {
    const r = await run(() => api.post(`/additional-work/${a.id}/send`), 'Change-order request sent to the customer');
    if (r) onChanged();
  };

  return (
    <>
      <SheetHeader className="border-b">
        <SheetTitle className="flex flex-wrap items-center gap-2">{a.number} <Pill tone={toneOf(a.status)}>{ADDITIONAL_STATUS_LABEL[a.status]}</Pill></SheetTitle>
        <SheetDescription>{ADDITIONAL_CATEGORY_LABEL[a.category]} · {a.project.name}</SheetDescription>
      </SheetHeader>
      <div className="space-y-5 px-4 pb-6">
        {a.status !== 'CUSTOMER_APPROVED' && (
          <div className="flex items-start gap-2 rounded-lg border border-warning/50 bg-warning/10 px-3 py-2.5 text-sm">
            <ShieldAlert className="mt-0.5 size-4 shrink-0 text-warning" />
            <span><b>Not approved until the customer approves.</b> The additional work must not be started or billed before then.</span>
          </div>
        )}
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <div><dt className="text-xs text-muted-foreground">Project</dt><dd className="font-medium">{a.project.name}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Customer</dt><dd>{a.project.customerName}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Job</dt><dd>{a.job ? fmtDate(a.job.date) : '-'}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Reported by</dt><dd>{a.reportedBy.name}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Estimated hours</dt><dd className="tabular-nums">{a.estimatedHours != null ? fmtHours(a.estimatedHours) : '-'}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Estimated material</dt><dd>{a.estimatedMaterial ?? '-'}</dd></div>
        </dl>
        <TextBlock label="Description" text={a.description} />
        <TextBlock label="Measurements" text={a.measurements} />
        <TextBlock label="Office note" text={a.officeNote} />
        {a.erpQuoteRef && (
          <div className="rounded-lg bg-muted/60 px-3 py-2 text-sm">GrünERP quotation <b>{a.erpQuoteRef}</b></div>
        )}
        {a.attachments.length > 0 && (
          <div>
            <div className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">Photos</div>
            <AttachmentGrid items={a.attachments} />
          </div>
        )}
        <div>
          <div className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">Status</div>
          <Timeline a={a} />
        </div>
        {!closed && (
          <div className="flex flex-wrap gap-2 border-t pt-4">
            {a.status === 'REPORTED' && <Button className="h-10" disabled={busy} onClick={() => setPrepare(true)}><PenLine /> Prepare change-order request</Button>}
            {a.status === 'REQUEST_PREPARED' && <Button className="h-10" disabled={busy} onClick={send}><Mail /> Send to customer</Button>}
            {(a.status === 'REQUEST_PREPARED' || a.status === 'SENT_TO_CUSTOMER') && (
              <Button variant={a.status === 'SENT_TO_CUSTOMER' ? 'default' : 'outline'} className="h-10" disabled={busy} onClick={() => setDecide(true)}><Check /> Record customer decision</Button>
            )}
          </div>
        )}
      </div>
      <PrepareDialog a={a} open={prepare} onOpenChange={setPrepare} onDone={onChanged} />
      <DecisionDialog a={a} open={decide} onOpenChange={setDecide} onDone={onChanged} />
    </>
  );
}

function PrepareDialog({ a, open, onOpenChange, onDone }: { a: AdditionalWorkDto; open: boolean; onOpenChange: (o: boolean) => void; onDone: () => void }) {
  const [hours, setHours] = useState(a.estimatedHours != null ? String(a.estimatedHours) : '');
  const [material, setMaterial] = useState(a.estimatedMaterial ?? '');
  const [note, setNote] = useState(a.officeNote ?? '');
  const { run, busy } = useAction();
  const valid = hours !== '' && Number(hours) > 0;
  const submit = async () => {
    const r = await run(
      () => api.post(`/additional-work/${a.id}/prepare`, { estimatedHours: Number(hours), estimatedMaterial: material.trim() || undefined, officeNote: note.trim() || undefined }),
      'Change-order request prepared in GrünERP',
    );
    if (r) {
      onOpenChange(false);
      onDone();
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Prepare change-order request</DialogTitle>
          <DialogDescription>A GrünERP quotation is created for {a.number}.</DialogDescription>
        </DialogHeader>
        <Field label="Estimated hours"><Input type="number" min={0} step="0.5" className="h-10" value={hours} onChange={(e) => setHours(e.target.value)} /></Field>
        <Field label="Estimated material"><Input className="h-10" value={material} onChange={(e) => setMaterial(e.target.value)} placeholder="e.g. 4 t gravel 0/32" /></Field>
        <Field label="Office note"><Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button disabled={busy || !valid} onClick={submit}>Create GrünERP quotation</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DecisionDialog({ a, open, onOpenChange, onDone }: { a: AdditionalWorkDto; open: boolean; onOpenChange: (o: boolean) => void; onDone: () => void }) {
  const [name, setName] = useState('');
  const [sig, setSig] = useState<string | null>(null);
  const { run, busy } = useAction();
  const decide = async (approved: boolean) => {
    const r = await run(
      () => api.post(`/additional-work/${a.id}/customer-decision`, { approved, customerName: name.trim(), signatureDataUrl: sig ?? undefined }),
      approved ? 'Customer approval recorded' : 'Customer rejection recorded',
    );
    if (r) {
      onOpenChange(false);
      onDone();
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Record customer decision</DialogTitle>
          <DialogDescription>Customer approval requires the customer name and a signature.</DialogDescription>
        </DialogHeader>
        <Field label="Customer name"><Input className="h-10" value={name} onChange={(e) => setName(e.target.value)} /></Field>
        {open && <SignaturePad onChange={setSig} />}
        <DialogFooter>
          <Button variant="destructive" disabled={busy || !name.trim()} onClick={() => decide(false)}><X /> Customer rejected</Button>
          <Button disabled={busy || !name.trim() || !sig} onClick={() => decide(true)}><Check /> Customer approved</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
