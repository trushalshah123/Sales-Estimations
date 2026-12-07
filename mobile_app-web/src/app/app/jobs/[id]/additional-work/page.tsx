'use client';

import { useParams } from 'next/navigation';
import { useState } from 'react';
import { AlertTriangle, Send, X } from 'lucide-react';
import { BackLink, Section, inputCls } from '@/components/field-b/ui';
import { AttachmentGrid, EmptyState, ErrorNote, Field, Loading, NativeSelect, Pill, SignaturePad, UploadButton, toneOf } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { api, fileUrl } from '@/lib/api';
import { useMe } from '@/lib/auth';
import { ADDITIONAL_CATEGORY_LABEL, ADDITIONAL_STATUS_LABEL, fmtDateTime, fmtHours } from '@/lib/format';
import { useAction, useApi } from '@/lib/hooks';
import type { AdditionalWorkCategory, AdditionalWorkDto, JobDetail } from '@/lib/types';

type Up = { url: string; name: string; mime: string };

function DecisionDialog({ item, onClose, onDone }: { item: AdditionalWorkDto | null; onClose: () => void; onDone: () => void }) {
  const { run, busy } = useAction();
  const [name, setName] = useState('');
  const [sig, setSig] = useState<string | null>(null);
  const decide = async (approved: boolean) => {
    if (!item) return;
    const r = await run(
      () => api.post(`/additional-work/${item.id}/customer-decision`, { approved, customerName: name.trim(), signatureDataUrl: sig ?? undefined }),
      approved ? 'Customer approval recorded' : 'Customer rejection recorded',
    );
    if (r) {
      setName('');
      setSig(null);
      onDone();
    }
  };
  return (
    <Dialog open={!!item} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Record customer approval</DialogTitle>
          <DialogDescription>{item?.number} · {item && ADDITIONAL_CATEGORY_LABEL[item.category]}</DialogDescription>
        </DialogHeader>
        <Field label="Customer name">
          <Input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <SignaturePad onChange={setSig} />
        <p className="text-xs text-muted-foreground">A signature is required to record an approval.</p>
        <div className="grid grid-cols-2 gap-2">
          <Button className="h-12" disabled={busy || !name.trim() || !sig} onClick={() => decide(true)}>Approve</Button>
          <Button variant="destructive" className="h-12" disabled={busy || !name.trim()} onClick={() => decide(false)}>Reject</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function AdditionalWorkPage() {
  const { id: jobId } = useParams<{ id: string }>();
  const me = useMe();
  const leader = me.role === 'TEAM_LEADER';
  const { data: job, error, loading, reload } = useApi<JobDetail>(`/jobs/${jobId}`);
  const projectId = job?.project.id;
  const list = useApi<AdditionalWorkDto[]>(projectId ? `/additional-work?projectId=${projectId}` : null);
  const { run, busy } = useAction();

  const [category, setCategory] = useState<AdditionalWorkCategory>('EXCAVATION');
  const [description, setDescription] = useState('');
  const [measurements, setMeasurements] = useState('');
  const [hours, setHours] = useState('');
  const [photos, setPhotos] = useState<Up[]>([]);
  const [deciding, setDeciding] = useState<AdditionalWorkDto | null>(null);

  if (loading && !job) return <Loading />;
  if (error || !job) return <div className="p-4"><ErrorNote message={error ?? 'Job not found'} onRetry={reload} /></div>;

  const submit = async () => {
    const h = parseFloat(hours.replace(',', '.'));
    const r = await run(
      () => api.post('/additional-work', {
        projectId: job.project.id, jobId: job.id, category, description: description.trim(),
        measurements: measurements.trim() || undefined, estimatedHours: Number.isFinite(h) ? h : undefined, attachments: photos,
      }),
      'Additional work reported to the office',
    );
    if (r) {
      setDescription(''); setMeasurements(''); setHours(''); setPhotos([]);
      void list.reload();
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <BackLink href={`/app/jobs/${job.id}`} label="Job" />
        <h1 className="text-xl font-semibold tracking-tight">Report additional work</h1>
        <p className="text-sm text-muted-foreground">{job.project.name}</p>
      </div>

      <div className="flex items-start gap-2 rounded-xl border border-warning/60 bg-[#fdecd9] px-3 py-2.5 text-sm text-[#7a3a08]">
        <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />
        <span>Additional work is only approved after customer approval. Do not start it before the approval is recorded.</span>
      </div>

      <Section title="New additional work">
        <Field label="Category">
          <NativeSelect className="h-11" value={category} onChange={(e) => setCategory(e.target.value as AdditionalWorkCategory)}>
            {(Object.keys(ADDITIONAL_CATEGORY_LABEL) as AdditionalWorkCategory[]).map((c) => <option key={c} value={c}>{ADDITIONAL_CATEGORY_LABEL[c]}</option>)}
          </NativeSelect>
        </Field>
        <Field label="Description">
          <Textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What is needed and why?" className="min-h-24" />
        </Field>
        <Field label="Measurements" hint="e.g. 12 m² additional excavation, depth 40 cm">
          <Input className={inputCls} value={measurements} onChange={(e) => setMeasurements(e.target.value)} />
        </Field>
        <Field label="Estimated additional hours">
          <Input inputMode="decimal" className={`${inputCls} tabular-nums`} value={hours} onChange={(e) => setHours(e.target.value)} />
        </Field>
        <div className="space-y-2">
          <UploadButton accept="image/*" label="Add photos" className="h-11" onUploaded={(f) => setPhotos((p) => [...p, ...f])} />
          {photos.length > 0 && (
            <div className="grid grid-cols-4 gap-2">
              {photos.map((p, i) => (
                <div key={p.url} className="relative aspect-square overflow-hidden rounded-lg border">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={fileUrl(p.url)} alt={p.name} className="size-full object-cover" />
                  <button type="button" aria-label="Remove photo" className="absolute right-0.5 top-0.5 grid size-6 place-items-center rounded-full bg-black/60 text-white" onClick={() => setPhotos(photos.filter((_, j) => j !== i))}>
                    <X className="size-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
        <Button className="h-12 w-full text-base" disabled={busy || description.trim().length < 3} onClick={submit}>
          <Send className="size-4" /> Report additional work
        </Button>
      </Section>

      <div>
        <h2 className="mb-2 text-sm font-semibold">Additional work on this project</h2>
        {list.loading && !list.data ? <Loading /> : list.error ? <ErrorNote message={list.error} onRetry={list.reload} /> : !list.data?.length ? (
          <EmptyState title="No additional work reported yet" />
        ) : (
          <div className="space-y-3">
            {list.data.map((a) => (
              <div key={a.id} className="rounded-2xl border bg-card p-4 shadow-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold">{ADDITIONAL_CATEGORY_LABEL[a.category]}</p>
                    <p className="text-xs text-muted-foreground tabular-nums">{a.number} · {fmtDateTime(a.createdAt)}</p>
                  </div>
                  <Pill tone={toneOf(a.status)}>{ADDITIONAL_STATUS_LABEL[a.status]}</Pill>
                </div>
                <p className="mt-2 text-sm">{a.description}</p>
                {a.measurements && <p className="mt-1 text-xs text-muted-foreground">Measurements: {a.measurements}</p>}
                {a.estimatedHours != null && <p className="text-xs text-muted-foreground tabular-nums">Estimated: {fmtHours(a.estimatedHours)}</p>}
                {a.erpQuoteRef && <p className="text-xs text-muted-foreground">GrünERP reference: {a.erpQuoteRef}</p>}
                {a.officeNote && <p className="mt-1 text-xs text-muted-foreground">Office note: {a.officeNote}</p>}
                {a.customerApprovedBy && <p className="mt-1 text-xs text-muted-foreground">Decision by {a.customerApprovedBy}{a.customerDecisionAt ? `, ${fmtDateTime(a.customerDecisionAt)}` : ''}</p>}
                <AttachmentGrid items={a.attachments} className="mt-2" />
                {leader && (a.status === 'REQUEST_PREPARED' || a.status === 'SENT_TO_CUSTOMER') && (
                  <Button className="mt-3 h-11 w-full" onClick={() => setDeciding(a)}>Record customer approval</Button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <DecisionDialog item={deciding} onClose={() => setDeciding(null)} onDone={() => { setDeciding(null); void list.reload(); }} />
    </div>
  );
}
