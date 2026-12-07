'use client';

import { useParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, FileText, Film, Info, Mic, Plus, Save, Send, Sparkles, Square, Trash2 } from 'lucide-react';
import { BackLink, Section, inputCls } from '@/components/field-b/ui';
import { AttachmentGrid, ErrorNote, Field, Loading, NativeSelect, Pill, SignaturePad, UploadButton, toneOf } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { api, fileUrl } from '@/lib/api';
import { useMe } from '@/lib/auth';
import { REPORT_STATUS_LABEL, fmtDateTime, fmtQty } from '@/lib/format';
import { useAction, useApi } from '@/lib/hooks';
import type { AttachmentKind, JobDetail, Material, MaterialUsageKind, MyResources, WorkReportDetail } from '@/lib/types';

type LineF = { servicePositionId: string; posNo: string; title: string; unit: string; plannedQty: number; completedQty: number; quantity: string; hours: string };
type MatF = { key: string; materialId: string; quantity: string; kind: MaterialUsageKind };
type MachF = { key: string; equipmentId: string; hours: string };
type Form = {
  lines: LineF[]; materials: MatF[]; machines: MachF[];
  actualHours: string; wasteQty: string; wasteUnit: string; disposalNote: string;
  comments: string; incompleteWork: string; delayReasons: string; siteConditions: string; additionalNeeds: string; progressPercent: number;
};

const KIND_LABEL: Record<MaterialUsageKind, string> = { CONSUMED: 'Consumed', RETURNED: 'Returned', LOSS: 'Loss' };
let seq = 0;
const key = () => `k${++seq}`;
const num = (s: string) => {
  const n = parseFloat(s.replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : 0;
};

function toForm(r: WorkReportDetail): Form {
  return {
    lines: r.lines.map((l) => ({
      servicePositionId: l.servicePosition.id, posNo: l.servicePosition.posNo, title: l.servicePosition.title, unit: l.servicePosition.unit,
      plannedQty: l.servicePosition.plannedQty, completedQty: l.servicePosition.completedQty, quantity: String(l.quantity), hours: String(l.hours),
    })),
    materials: r.materials.map((m) => ({ key: key(), materialId: m.material.id, quantity: String(m.quantity), kind: m.kind })),
    machines: r.machines.map((m) => ({ key: key(), equipmentId: m.equipment.id, hours: String(m.hours) })),
    actualHours: String(r.actualHours ?? 0),
    wasteQty: r.wasteQty != null ? String(r.wasteQty) : '',
    wasteUnit: r.wasteUnit ?? 'm³',
    disposalNote: r.disposalNote ?? '',
    comments: r.comments ?? '', incompleteWork: r.incompleteWork ?? '', delayReasons: r.delayReasons ?? '',
    siteConditions: r.siteConditions ?? '', additionalNeeds: r.additionalNeeds ?? '', progressPercent: r.progressPercent ?? 0,
  };
}

export default function WorkReportPage() {
  const { id: jobId } = useParams<{ id: string }>();
  const me = useMe();
  const leader = me.role === 'TEAM_LEADER';
  const { data: job } = useApi<JobDetail>(`/jobs/${jobId}`);
  const { data: materials } = useApi<Material[]>('/materials');
  const { data: resources } = useApi<MyResources>('/me/resources');
  const { run, busy } = useAction();

  const [report, setReport] = useState<WorkReportDetail | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [customerName, setCustomerName] = useState('');
  const [signature, setSignature] = useState<string | null>(null);
  const [transcript, setTranscript] = useState('');
  const [aiDrafted, setAiDrafted] = useState(false);
  const [recording, setRecording] = useState(false);
  const [voiceBusy, setVoiceBusy] = useState(false);
  const recRef = useRef<MediaRecorder | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const apply = useCallback((r: WorkReportDetail) => {
    setReport(r);
    setForm(toForm(r));
    setAiDrafted(r.aiDrafted);
  }, []);

  const load = useCallback(async () => {
    try {
      apply(await api.post<WorkReportDetail>('/work-reports', { jobId }));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the work report');
    }
  }, [jobId, apply]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (recRef.current && recRef.current.state !== 'inactive') recRef.current.stop();
  }, []);

  if (error) return <div className="p-4"><ErrorNote message={error} onRetry={load} /></div>;
  if (!report || !form) return <Loading />;

  const editable = report.status === 'DRAFT' || report.status === 'RETURNED';
  const ro = !editable;
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));
  const machines = (resources?.equipment ?? []).filter((e) => e.kind === 'MACHINE');
  const matById = (mid: string) => materials?.find((m) => m.id === mid);

  const payload = () => ({
    comments: form.comments, incompleteWork: form.incompleteWork, delayReasons: form.delayReasons, siteConditions: form.siteConditions,
    additionalNeeds: form.additionalNeeds, progressPercent: form.progressPercent,
    wasteQty: form.wasteQty.trim() === '' ? null : num(form.wasteQty), wasteUnit: form.wasteQty.trim() === '' ? null : form.wasteUnit, disposalNote: form.disposalNote,
    actualHours: num(form.actualHours),
    lines: form.lines.map((l) => ({ servicePositionId: l.servicePositionId, quantity: num(l.quantity), hours: num(l.hours) })),
    materials: form.materials.filter((m) => m.materialId).map((m) => ({ materialId: m.materialId, quantity: num(m.quantity), kind: m.kind })),
    machines: form.machines.filter((m) => m.equipmentId).map((m) => ({ equipmentId: m.equipmentId, hours: num(m.hours) })),
  });

  const save = async (toast = 'Draft saved') => {
    const r = await run(() => api.patch<WorkReportDetail>(`/work-reports/${report.id}`, payload()), toast || undefined);
    if (r) apply(r);
    return r;
  };

  const submit = async () => {
    if (!customerName.trim() || !signature) return;
    const saved = await run(() => api.patch<WorkReportDetail>(`/work-reports/${report.id}`, payload()));
    if (!saved) return;
    const r = await run(() => api.post<WorkReportDetail>(`/work-reports/${report.id}/submit`, { customerName: customerName.trim(), signatureDataUrl: signature }), 'Work report submitted');
    if (r) apply(r);
  };

  const addFiles = async (kind: AttachmentKind, files: { url: string; name: string; mime: string }[]) => {
    for (const f of files) {
      const a = await run(() => api.post<WorkReportDetail['attachments'][number]>(`/work-reports/${report.id}/attachments`, { kind, ...f }));
      if (a) setReport((r) => (r ? { ...r, attachments: [...r.attachments, a] } : r));
    }
  };

  const applySuggestion = (res: { transcript: string; suggested: Partial<Record<'comments' | 'siteConditions' | 'incompleteWork' | 'delayReasons', string>> }) => {
    setForm((f) => (f ? { ...f, ...Object.fromEntries(Object.entries(res.suggested).filter(([, v]) => typeof v === 'string' && v)) } : f));
    setTranscript(res.transcript);
    setAiDrafted(true);
  };

  const sendTranscript = async (text?: string) => {
    const body = text?.trim() ? { transcript: text.trim() } : {};
    const res = await run(
      () => api.post<{ transcript: string; suggested: Partial<Record<'comments' | 'siteConditions' | 'incompleteWork' | 'delayReasons', string>> }>(`/work-reports/${report.id}/voice`, body),
      'Assistant suggestions added to the text fields — please check them',
    );
    if (res) applySuggestion(res);
  };

  const finishRecording = async (chunks: Blob[], mime: string) => {
    setVoiceBusy(true);
    const ext = mime.includes('mp4') ? 'm4a' : mime.includes('ogg') ? 'ogg' : 'webm';
    const up = await run(() => api.upload(new Blob(chunks, { type: mime }), `voice-note.${ext}`));
    if (up) {
      await addFiles('VOICE_NOTE', [{ ...up, mime: up.mime || mime }]);
      await sendTranscript();
    }
    setVoiceBusy(false);
  };

  const toggleRecord = async () => {
    if (recording) {
      recRef.current?.stop();
      return;
    }
    if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      await sendTranscript();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      rec.onstop = () => {
        if (timerRef.current) clearTimeout(timerRef.current);
        stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
        void finishRecording(chunks, rec.mimeType || 'audio/webm');
      };
      rec.start();
      recRef.current = rec;
      setRecording(true);
      timerRef.current = setTimeout(() => rec.state !== 'inactive' && rec.stop(), 30000);
    } catch {
      // No microphone permission: fall back to the simulated recording.
      await sendTranscript();
    }
  };

  const att = (kinds: AttachmentKind[]) => report.attachments.filter((a) => kinds.includes(a.kind));
  const statusTone = toneOf(report.status);
  const textField = (k: 'comments' | 'incompleteWork' | 'delayReasons' | 'siteConditions' | 'additionalNeeds', label: string, hint?: string) => (
    <Field label={label} hint={hint}>
      <Textarea value={form[k]} readOnly={ro} onChange={(e) => set(k, e.target.value)} className="min-h-20" />
    </Field>
  );

  return (
    <div className="space-y-4">
      <div>
        <BackLink href={`/app/jobs/${jobId}`} label="Job" />
        <h1 className="text-xl font-semibold tracking-tight">Work report</h1>
        <p className="text-sm text-muted-foreground">
          {report.number} · {report.project.name}
          {job ? ` · ${job.team.name}` : ''}
        </p>
      </div>

      <div className={report.status === 'RETURNED' ? 'rounded-2xl border border-warning bg-[#fdecd9] p-4' : 'rounded-2xl border bg-card p-4'}>
        <div className="flex items-center justify-between gap-2">
          <Pill tone={statusTone} className="text-sm">{REPORT_STATUS_LABEL[report.status]}</Pill>
          {report.submittedAt && <span className="text-xs text-muted-foreground">Submitted {fmtDateTime(report.submittedAt)}</span>}
        </div>
        {report.status === 'DRAFT' && <p className="mt-2 text-sm text-muted-foreground">Fill in what the team did today. Save the draft at any time.</p>}
        {report.status === 'RETURNED' && (
          <div className="mt-2 flex items-start gap-2 text-sm text-[#7a3a08]">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />
            <div>
              <p className="font-semibold">Returned by the office{report.reviewer ? ` (${report.reviewer.name})` : ''}</p>
              <p>{report.reviewNote ?? 'Please review and submit again.'}</p>
            </div>
          </div>
        )}
        {report.status === 'SUBMITTED' && <p className="mt-2 text-sm text-muted-foreground">Waiting for review by the office. Editing is locked.</p>}
        {report.status === 'APPROVED' && (
          <div className="mt-2 space-y-1 text-sm">
            <p className="flex items-center gap-1.5 font-medium text-success"><CheckCircle2 className="size-4" /> Approved{report.approvedAt ? ` ${fmtDateTime(report.approvedAt)}` : ''}</p>
            {report.erpTransferredAt && <p className="text-muted-foreground">Transferred to GrünERP {fmtDateTime(report.erpTransferredAt)}</p>}
            {report.pdfUrl && (
              <a href={fileUrl(report.pdfUrl)} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 font-medium text-primary underline">
                <FileText className="size-4" /> Open work report (PDF)
              </a>
            )}
          </div>
        )}
      </div>

      <Section title="Completed services & quantities" hint="Enter what was completed today per service position.">
        {form.lines.length === 0 && <p className="text-sm text-muted-foreground">This job has no service positions.</p>}
        {form.lines.map((l, i) => (
          <div key={l.servicePositionId} className="rounded-xl border bg-background p-3">
            <p className="text-sm font-semibold"><span className="tabular-nums text-moss">{l.posNo}</span> {l.title}</p>
            <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
              Planned {fmtQty(l.plannedQty, l.unit)} · Completed so far {fmtQty(l.completedQty, l.unit)}
            </p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <Field label={`Quantity today (${l.unit})`}>
                <Input inputMode="decimal" className={inputCls} value={l.quantity} readOnly={ro} onChange={(e) => set('lines', form.lines.map((x, j) => (j === i ? { ...x, quantity: e.target.value } : x)))} />
              </Field>
              <Field label="Hours">
                <Input inputMode="decimal" className={inputCls} value={l.hours} readOnly={ro} onChange={(e) => set('lines', form.lines.map((x, j) => (j === i ? { ...x, hours: e.target.value } : x)))} />
              </Field>
            </div>
          </div>
        ))}
      </Section>

      <Section title="Actual working hours" hint="Prefilled from the recorded team work time. Adjust if needed.">
        <Input inputMode="decimal" className={`${inputCls} tabular-nums`} value={form.actualHours} readOnly={ro} onChange={(e) => set('actualHours', e.target.value)} />
      </Section>

      <Section title="Material consumption">
        {form.materials.map((m) => {
          const mat = matById(m.materialId);
          return (
            <div key={m.key} className="space-y-2 rounded-xl border bg-background p-3">
              <NativeSelect className="h-11" value={m.materialId} disabled={ro} onChange={(e) => set('materials', form.materials.map((x) => (x.key === m.key ? { ...x, materialId: e.target.value } : x)))}>
                <option value="">Select material…</option>
                {materials?.map((x) => <option key={x.id} value={x.id}>{x.name} ({x.unit})</option>)}
              </NativeSelect>
              <div className="flex gap-2">
                <Input inputMode="decimal" className={`${inputCls} min-w-0 flex-1 tabular-nums`} placeholder={`Quantity${mat ? ` (${mat.unit})` : ''}`} value={m.quantity} readOnly={ro} onChange={(e) => set('materials', form.materials.map((x) => (x.key === m.key ? { ...x, quantity: e.target.value } : x)))} />
                <NativeSelect className="h-11 w-32" value={m.kind} disabled={ro} onChange={(e) => set('materials', form.materials.map((x) => (x.key === m.key ? { ...x, kind: e.target.value as MaterialUsageKind } : x)))}>
                  {(Object.keys(KIND_LABEL) as MaterialUsageKind[]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
                </NativeSelect>
                {!ro && (
                  <Button type="button" variant="outline" className="size-11" aria-label="Remove material" onClick={() => set('materials', form.materials.filter((x) => x.key !== m.key))}>
                    <Trash2 className="size-4" />
                  </Button>
                )}
              </div>
            </div>
          );
        })}
        {form.materials.length === 0 && ro && <p className="text-sm text-muted-foreground">No material recorded.</p>}
        {!ro && (
          <Button type="button" variant="outline" className="h-11 w-full" onClick={() => set('materials', [...form.materials, { key: key(), materialId: '', quantity: '', kind: 'CONSUMED' }])}>
            <Plus className="size-4" /> Add material
          </Button>
        )}
      </Section>

      <Section title="Machinery usage">
        {form.machines.map((m) => (
          <div key={m.key} className="flex gap-2">
            <NativeSelect className="h-11 min-w-0 flex-1" value={m.equipmentId} disabled={ro} onChange={(e) => set('machines', form.machines.map((x) => (x.key === m.key ? { ...x, equipmentId: e.target.value } : x)))}>
              <option value="">Select machine…</option>
              {machines.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </NativeSelect>
            <Input inputMode="decimal" className={`${inputCls} w-20 tabular-nums`} placeholder="Hours" value={m.hours} readOnly={ro} onChange={(e) => set('machines', form.machines.map((x) => (x.key === m.key ? { ...x, hours: e.target.value } : x)))} />
            {!ro && (
              <Button type="button" variant="outline" className="size-11" aria-label="Remove machine" onClick={() => set('machines', form.machines.filter((x) => x.key !== m.key))}>
                <Trash2 className="size-4" />
              </Button>
            )}
          </div>
        ))}
        {form.machines.length === 0 && ro && <p className="text-sm text-muted-foreground">No machinery recorded.</p>}
        {!ro && (
          <Button type="button" variant="outline" className="h-11 w-full" onClick={() => set('machines', [...form.machines, { key: key(), equipmentId: '', hours: '' }])}>
            <Plus className="size-4" /> Add machinery
          </Button>
        )}
      </Section>

      <Section title="Waste quantities & disposal documentation">
        <div className="grid grid-cols-[1fr_6rem] gap-2">
          <Field label="Waste quantity">
            <Input inputMode="decimal" className={`${inputCls} tabular-nums`} value={form.wasteQty} readOnly={ro} onChange={(e) => set('wasteQty', e.target.value)} />
          </Field>
          <Field label="Unit">
            <NativeSelect className="h-11" value={form.wasteUnit} disabled={ro} onChange={(e) => set('wasteUnit', e.target.value)}>
              <option value="m³">m³</option>
              <option value="t">t</option>
              <option value="kg">kg</option>
            </NativeSelect>
          </Field>
        </div>
        <Field label="Disposal documentation" hint="Where was the waste taken? Delivery note number, disposal site.">
          <Textarea value={form.disposalNote} readOnly={ro} onChange={(e) => set('disposalNote', e.target.value)} />
        </Field>
      </Section>

      <Section title="Photos & media" hint="Before and after photos, videos and voice notes.">
        {(
          [
            ['Before photos', 'REPORT_PHOTO_BEFORE', 'image/*', 'Add before photos'],
            ['After photos', 'REPORT_PHOTO_AFTER', 'image/*', 'Add after photos'],
            ['Videos', 'VIDEO', 'video/*', 'Add video'],
            ['Voice notes', 'VOICE_NOTE', 'audio/*', 'Add voice note file'],
          ] as [string, AttachmentKind, string, string][]
        ).map(([title, kind, accept, label]) => {
          const items = att([kind]);
          return (
            <div key={kind} className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-medium">{title} <span className="text-muted-foreground tabular-nums">({items.length})</span></p>
                {!ro && <UploadButton accept={accept} label={label} className="h-11" onUploaded={(f) => addFiles(kind, f)} />}
              </div>
              {kind === 'VIDEO' || kind === 'VOICE_NOTE' ? (
                <div className="space-y-2">
                  {items.map((a) =>
                    kind === 'VIDEO' ? (
                      <video key={a.id} src={fileUrl(a.url)} controls className="max-h-48 w-full rounded-lg border bg-black" />
                    ) : (
                      <audio key={a.id} src={fileUrl(a.url)} controls className="w-full" />
                    ),
                  )}
                </div>
              ) : (
                <AttachmentGrid items={items} />
              )}
            </div>
          );
        })}
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><Film className="size-3.5" /> Files are stored with the work report and sent to GrünERP on approval.</p>
      </Section>

      <Section title="Voice note to text" hint="Speak or paste what happened. The Assistant structures it into the text fields below.">
        <div className="flex items-start gap-2 rounded-lg bg-accent px-3 py-2 text-xs text-accent-foreground">
          <Info className="mt-0.5 size-4 shrink-0" />
          <span>Assistant suggestions never contain hours, quantities or materials — please check before saving.</span>
        </div>
        {aiDrafted && (
          <p className="flex items-center gap-1.5 text-xs font-medium text-moss"><Sparkles className="size-3.5" /> Drafted with the Assistant — review the texts below.</p>
        )}
        {!ro && (
          <>
            <Button type="button" variant={recording ? 'destructive' : 'default'} className="h-12 w-full text-base" disabled={voiceBusy || busy} onClick={toggleRecord}>
              {recording ? <><Square className="size-4" /> Stop recording (max. 30 s)</> : <><Mic className="size-4" /> {voiceBusy ? 'Processing…' : 'Record voice note'}</>}
            </Button>
            <Field label="Or type/paste the transcript">
              <Textarea value={transcript} onChange={(e) => setTranscript(e.target.value)} placeholder="e.g. Hedge cut done, paving laid, one pallet of edging missing…" />
            </Field>
            <Button type="button" variant="outline" className="h-11 w-full" disabled={!transcript.trim() || busy} onClick={() => sendTranscript(transcript)}>
              <Sparkles className="size-4" /> Create text suggestions
            </Button>
          </>
        )}
        {ro && transcript === '' && report.voiceTranscript && <p className="text-sm text-muted-foreground">Transcript: {report.voiceTranscript}</p>}
      </Section>

      <Section title="Written report">
        {textField('comments', 'Comments')}
        {textField('incompleteWork', 'Incomplete work')}
        {textField('delayReasons', 'Reasons for delays')}
        {textField('siteConditions', 'Site conditions')}
        {textField('additionalNeeds', 'Additional work requirements', 'Describe work that needs a change-order request.')}
        <Field label={`Project progress: ${form.progressPercent}%`}>
          <input type="range" min={0} max={100} step={5} value={form.progressPercent} disabled={ro} onChange={(e) => set('progressPercent', Number(e.target.value))} className="h-11 w-full accent-[var(--primary)]" />
        </Field>
      </Section>

      {editable && (
        <Button type="button" variant="outline" className="h-12 w-full text-base" disabled={busy} onClick={() => save()}>
          <Save className="size-4" /> Save draft
        </Button>
      )}

      {editable && leader && (
        <Section title="Customer signature" hint="The customer confirms the completed work with their signature.">
          <Field label="Customer name">
            <Input className={inputCls} value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Name of the person signing" />
          </Field>
          <SignaturePad onChange={setSignature} />
          <Button type="button" className="h-12 w-full text-base" disabled={busy || !customerName.trim() || !signature} onClick={submit}>
            <Send className="size-4" /> Submit work report
          </Button>
          {(!customerName.trim() || !signature) && <p className="text-xs text-muted-foreground">Enter the customer name and a signature to submit.</p>}
        </Section>
      )}
      {editable && !leader && (
        <div className="rounded-xl border bg-card p-3 text-sm text-muted-foreground">Your Team Leader submits the report with the customer&apos;s signature.</div>
      )}
      {report.status !== 'DRAFT' && report.status !== 'RETURNED' && report.customerName && (
        <Section title="Customer signature">
          <p className="text-sm">Signed by <span className="font-medium">{report.customerName}</span>{report.signedAt ? ` on ${fmtDateTime(report.signedAt)}` : ''}</p>
          {report.signatureDataUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={report.signatureDataUrl.startsWith('data:') ? report.signatureDataUrl : fileUrl(report.signatureDataUrl)} alt="Customer signature" className="h-24 rounded-lg border bg-white" />
          )}
        </Section>
      )}
    </div>
  );
}
