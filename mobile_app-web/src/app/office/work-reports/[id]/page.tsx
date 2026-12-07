'use client';

import { ArrowLeft, CheckCircle2, Download, FileText, Mic, Send, Undo2 } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { Panel, TextBlock } from '@/components/office/common';
import { AttachmentGrid, ErrorNote, Field, Loading, PageHeader, Pill, toneOf } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { api, fileUrl } from '@/lib/api';
import { fmtDate, fmtDateTime, fmtHours, fmtQty, REPORT_STATUS_LABEL } from '@/lib/format';
import { useAction, useApi } from '@/lib/hooks';
import type { WorkReportDetail } from '@/lib/types';

type Edit = Record<string, { quantity: string; hours: string }>;

export default function WorkReportDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { data, error, loading, reload, setData } = useApi<WorkReportDetail>(`/work-reports/${id}`);
  const [edits, setEdits] = useState<Edit>({});
  const [returnOpen, setReturnOpen] = useState(false);
  const [note, setNote] = useState('');
  const [justApproved, setJustApproved] = useState(false);
  const { run, busy } = useAction();

  const editable = data?.status === 'SUBMITTED';
  const val = (lineId: string, field: 'quantity' | 'hours', orig: number) => edits[lineId]?.[field] ?? String(orig);

  const changedLines = useMemo(() => {
    if (!data) return [];
    return data.lines
      .map((l) => {
        const e = edits[l.id];
        const quantity = e ? Number(e.quantity) : l.quantity;
        const hours = e ? Number(e.hours) : l.hours;
        return { servicePositionId: l.servicePosition.id, quantity, hours, changed: quantity !== l.quantity || hours !== l.hours };
      })
      .filter((l) => l.changed);
  }, [data, edits]);

  const setEdit = (lineId: string, field: 'quantity' | 'hours', v: string, l: WorkReportDetail['lines'][number]) =>
    setEdits((p) => ({ ...p, [lineId]: { ...{ quantity: String(l.quantity), hours: String(l.hours) }, ...p[lineId], [field]: v } }));

  if (loading && !data) return <Loading />;
  if (error && !data) return <ErrorNote message={error} onRetry={reload} />;
  if (!data) return null;

  const invalid = Object.values(edits).some((e) => !Number.isFinite(Number(e.quantity)) || !Number.isFinite(Number(e.hours)) || Number(e.quantity) < 0 || Number(e.hours) < 0 || e.quantity === '' || e.hours === '');

  const approve = async () => {
    const res = await run(
      () => api.post<WorkReportDetail>(`/work-reports/${id}/approve`, changedLines.length ? { lines: changedLines.map(({ servicePositionId, quantity, hours }) => ({ servicePositionId, quantity, hours })) } : {}),
      'Work report approved and transferred to GrünERP',
    );
    if (res) {
      setData(res);
      setEdits({});
      setJustApproved(true);
    }
  };
  const doReturn = async () => {
    const res = await run(() => api.post<WorkReportDetail>(`/work-reports/${id}/return`, { note: note.trim() }), 'Work report returned to the team');
    if (res) {
      setData(res);
      setReturnOpen(false);
      setNote('');
    }
  };

  const photos = data.attachments;
  const totalHours = data.lines.reduce((s, l) => s + Number(val(l.id, 'hours', l.hours) || 0), 0);

  return (
    <div className="space-y-4">
      <Link href="/office/work-reports" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Work reports
      </Link>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-2">
            {data.number} <Pill tone={toneOf(data.status)}>{REPORT_STATUS_LABEL[data.status]}</Pill>
          </span>
        }
        subtitle={`${data.project.name} · ${fmtDate(data.date)} · ${data.team.name}`}
        actions={
          editable ? (
            <>
              <Button variant="outline" className="h-10" onClick={() => setReturnOpen(true)} disabled={busy}>
                <Undo2 /> Return to team
              </Button>
              <Button className="h-10" onClick={approve} disabled={busy || invalid}>
                <Send /> Approve &amp; transfer to GrünERP
              </Button>
            </>
          ) : data.status === 'APPROVED' && data.pdfUrl ? (
            <a href={fileUrl(data.pdfUrl)} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center gap-1.5 rounded-lg border bg-background px-3 text-sm font-medium hover:bg-muted">
              <Download className="size-4" /> Download PDF
            </a>
          ) : null
        }
      />

      {justApproved && data.status === 'APPROVED' && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-success/40 bg-success/10 px-4 py-3 text-sm">
          <CheckCircle2 className="size-5 text-success" />
          <span className="font-medium">Approved and transferred to GrünERP{data.erpTransferredAt ? ` at ${fmtDateTime(data.erpTransferredAt)}` : ''}.</span>
          {data.pdfUrl && (
            <a href={fileUrl(data.pdfUrl)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-primary underline">
              <FileText className="size-4" /> Open PDF
            </a>
          )}
        </div>
      )}
      {data.status === 'APPROVED' && !justApproved && data.erpTransferredAt && (
        <div className="rounded-xl border bg-card px-4 py-3 text-sm">Transferred to GrünERP {fmtDateTime(data.erpTransferredAt)}{data.reviewer ? ` · reviewed by ${data.reviewer.name}` : ''}</div>
      )}
      {data.status === 'RETURNED' && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm">
          <b>Returned to the team.</b> {data.reviewNote}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title="Job and project" className="lg:col-span-1">
          <dl className="grid grid-cols-2 gap-3 p-4 text-sm">
            <div><dt className="text-xs text-muted-foreground">Project</dt><dd className="font-medium">{data.project.name}</dd></div>
            <div><dt className="text-xs text-muted-foreground">GrünERP no.</dt><dd className="tabular-nums">{data.project.erpNumber}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Job date</dt><dd>{fmtDate(data.job.date)} · {data.job.startTime}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Team</dt><dd>{data.team.name}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Submitted by</dt><dd>{data.submittedBy.name}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Submitted</dt><dd>{data.submittedAt ? fmtDateTime(data.submittedAt) : '-'}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Progress</dt><dd className="tabular-nums">{Math.round(data.progressPercent)}%</dd></div>
            <div><dt className="text-xs text-muted-foreground">Actual hours (team)</dt><dd className="tabular-nums">{fmtHours(data.actualHours)}</dd></div>
          </dl>
        </Panel>

        <Panel
          title="Service positions"
          className="lg:col-span-2"
          actions={editable ? <span className="text-xs text-muted-foreground">Quantities and hours can be corrected before approval</span> : undefined}
        >
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Pos.</TableHead>
                <TableHead>Service position</TableHead>
                <TableHead className="text-right">Planned</TableHead>
                <TableHead className="text-right">Completed so far</TableHead>
                <TableHead className="w-32">Quantity today</TableHead>
                <TableHead className="w-28">Hours</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.lines.map((l) => {
                const changed = edits[l.id] && (Number(edits[l.id].quantity) !== l.quantity || Number(edits[l.id].hours) !== l.hours);
                return (
                  <TableRow key={l.id}>
                    <TableCell className="tabular-nums">{l.servicePosition.posNo}</TableCell>
                    <TableCell className="font-medium">{l.servicePosition.title}</TableCell>
                    <TableCell className="text-right tabular-nums">{fmtQty(l.servicePosition.plannedQty, l.servicePosition.unit)}</TableCell>
                    <TableCell className="text-right tabular-nums">{fmtQty(l.servicePosition.completedQty, l.servicePosition.unit)}</TableCell>
                    <TableCell>
                      {editable ? (
                        <div className="flex items-center gap-1">
                          <Input type="number" min={0} step="any" className={`h-9 tabular-nums ${changed ? 'border-warning' : ''}`} aria-label={`Quantity ${l.servicePosition.title}`} value={val(l.id, 'quantity', l.quantity)} onChange={(e) => setEdit(l.id, 'quantity', e.target.value, l)} />
                          <span className="text-xs text-muted-foreground">{l.servicePosition.unit}</span>
                        </div>
                      ) : (
                        <span className="tabular-nums">{fmtQty(l.quantity, l.servicePosition.unit)}</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {editable ? (
                        <Input type="number" min={0} step="any" className={`h-9 tabular-nums ${changed ? 'border-warning' : ''}`} aria-label={`Hours ${l.servicePosition.title}`} value={val(l.id, 'hours', l.hours)} onChange={(e) => setEdit(l.id, 'hours', e.target.value, l)} />
                      ) : (
                        <span className="tabular-nums">{fmtHours(l.hours)}</span>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
              <TableRow className="bg-muted/40 font-medium">
                <TableCell colSpan={5} className="text-right">Hours on positions / actual team hours</TableCell>
                <TableCell className="tabular-nums">{fmtHours(totalHours)} / {fmtHours(data.actualHours)}</TableCell>
              </TableRow>
            </TableBody>
          </Table>
          {changedLines.length > 0 && editable && <p className="border-t px-4 py-2 text-xs text-warning">{changedLines.length} position(s) corrected by Office Staff. The correction is audited on approval.</p>}
        </Panel>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title="Materials">
          {data.materials.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">No materials reported.</p>
          ) : (
            <ul className="divide-y text-sm">
              {data.materials.map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-2 px-4 py-2.5">
                  <span>{m.material.name}</span>
                  <span className="flex items-center gap-2">
                    <span className="tabular-nums">{fmtQty(m.quantity, m.material.unit)}</span>
                    <Pill tone={m.kind === 'LOSS' ? 'orange' : 'neutral'}>{m.kind === 'CONSUMED' ? 'Consumed' : m.kind === 'RETURNED' ? 'Returned' : 'Loss'}</Pill>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Machinery">
          {data.machines.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">No machinery reported.</p>
          ) : (
            <ul className="divide-y text-sm">
              {data.machines.map((m) => (
                <li key={m.id} className="flex items-center justify-between px-4 py-2.5">
                  <span>{m.equipment.name}</span>
                  <span className="tabular-nums">{fmtHours(m.hours)}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Waste and disposal">
          <div className="space-y-2 p-4 text-sm">
            {data.wasteQty != null ? <div className="tabular-nums">{fmtQty(data.wasteQty, data.wasteUnit ?? '')}</div> : <p className="text-muted-foreground">No waste reported.</p>}
            <TextBlock label="Disposal" text={data.disposalNote} />
          </div>
        </Panel>
      </div>

      <Panel title="Notes from the site">
        <div className="grid gap-4 p-4 sm:grid-cols-2">
          <TextBlock label="Comments" text={data.comments} />
          <TextBlock label="Incomplete work" text={data.incompleteWork} />
          <TextBlock label="Delays" text={data.delayReasons} />
          <TextBlock label="Site conditions" text={data.siteConditions} />
          <TextBlock label="Additional needs" text={data.additionalNeeds} />
          {!data.comments && !data.incompleteWork && !data.delayReasons && !data.siteConditions && !data.additionalNeeds && <p className="text-sm text-muted-foreground">No comments.</p>}
        </div>
        {data.voiceTranscript && (
          <div className="border-t p-4">
            <div className="mb-1 flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              <Mic className="size-3.5" /> Voice transcript {data.aiDrafted && <Pill tone="moss">Assistant draft</Pill>}
            </div>
            <p className="rounded-lg bg-muted/60 p-3 text-sm italic">{data.voiceTranscript}</p>
          </div>
        )}
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title={`Photos and media (${photos.length})`}>
          <div className="p-4">{photos.length ? <AttachmentGrid items={photos} /> : <p className="text-sm text-muted-foreground">No photos attached.</p>}</div>
        </Panel>
        <Panel title="Customer confirmation">
          <div className="space-y-2 p-4 text-sm">
            {data.customerName ? (
              <>
                <div>Signed by <b>{data.customerName}</b>{data.signedAt ? ` on ${fmtDateTime(data.signedAt)}` : ''}</div>
                {data.signatureDataUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={data.signatureDataUrl} alt="Customer signature" className="h-32 rounded-lg border bg-white object-contain p-2" />
                )}
              </>
            ) : (
              <p className="text-muted-foreground">No customer signature.</p>
            )}
          </div>
        </Panel>
      </div>

      <Dialog open={returnOpen} onOpenChange={setReturnOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Return to team</DialogTitle>
            <DialogDescription>The Team Leader is notified and can edit and resubmit the work report.</DialogDescription>
          </DialogHeader>
          <Field label="Note for the Team Leader">
            <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="What needs to be corrected?" rows={4} />
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReturnOpen(false)}>Cancel</Button>
            <Button onClick={doReturn} disabled={busy || note.trim().length < 3}>Return work report</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
