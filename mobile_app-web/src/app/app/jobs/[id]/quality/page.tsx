'use client';

import { useParams } from 'next/navigation';
import { useState } from 'react';
import { Check, CheckCircle2, ClipboardCheck, Send, X } from 'lucide-react';
import { BackLink, Section, inputCls } from '@/components/field-b/ui';
import { ErrorNote, Field, Loading, NativeSelect, Pill, SignaturePad, toneOf } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { api } from '@/lib/api';
import { useMe } from '@/lib/auth';
import { ISSUE_TYPE_LABEL, fmtDateTime } from '@/lib/format';
import { useAction, useApi } from '@/lib/hooks';
import type { IssueType, JobDetail, QualityDto } from '@/lib/types';
import { cn } from '@/lib/utils';

type Answer = { ok: boolean | null; note: string };

export default function QualityPage() {
  const { id: jobId } = useParams<{ id: string }>();
  const me = useMe();
  const leader = me.role === 'TEAM_LEADER';
  const { data: job, error, loading, reload } = useApi<JobDetail>(`/jobs/${jobId}`);
  const projectId = job?.project.id;
  const q = useApi<QualityDto>(projectId ? `/projects/${projectId}/quality` : null);
  const { run, busy } = useAction();

  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [checkNote, setCheckNote] = useState('');
  const [issueType, setIssueType] = useState<IssueType>('DEFECT');
  const [issueText, setIssueText] = useState('');
  const [accName, setAccName] = useState('');
  const [accRemarks, setAccRemarks] = useState('');
  const [accSig, setAccSig] = useState<string | null>(null);

  if (loading && !job) return <Loading />;
  if (error || !job) return <div className="p-4"><ErrorNote message={error ?? 'Job not found'} onRetry={reload} /></div>;
  if (q.loading && !q.data) return <Loading />;
  if (q.error || !q.data) return <div className="p-4"><ErrorNote message={q.error ?? 'Could not load quality control'} onRetry={q.reload} /></div>;

  const quality = q.data;
  const pid = job.project.id;
  const ans = (l: string): Answer => answers[l] ?? { ok: null, note: '' };
  const setAns = (l: string, patch: Partial<Answer>) => setAnswers((a) => ({ ...a, [l]: { ...ans(l), ...patch } }));
  const allAnswered = quality.template.every((l) => ans(l).ok !== null);

  const saveCheck = async () => {
    const r = await run(
      () => api.post(`/projects/${pid}/quality-checks`, {
        items: quality.template.map((l) => ({ label: l, ok: ans(l).ok === true, note: ans(l).note.trim() || undefined })),
        note: checkNote.trim() || undefined,
      }),
      'Quality control saved',
    );
    if (r) { setAnswers({}); setCheckNote(''); void q.reload(); }
  };
  const reportIssue = async () => {
    const r = await run(() => api.post(`/projects/${pid}/issues`, { type: issueType, description: issueText.trim() }), 'Reported to the Operational Manager');
    if (r) { setIssueText(''); void q.reload(); }
  };
  const accept = async () => {
    if (!accSig) return;
    const r = await run(() => api.post(`/projects/${pid}/acceptance`, { customerName: accName.trim(), signatureDataUrl: accSig, remarks: accRemarks.trim() || undefined }), 'Project accepted');
    if (r) void q.reload();
  };

  return (
    <div className="space-y-4">
      <div>
        <BackLink href={`/app/jobs/${job.id}`} label="Job" />
        <h1 className="text-xl font-semibold tracking-tight">Quality control</h1>
        <p className="text-sm text-muted-foreground">{job.project.name}</p>
      </div>

      {leader ? (
        <Section title="Quality control checklist" hint="Check every point on site before the customer acceptance.">
          {quality.template.map((l) => {
            const a = ans(l);
            return (
              <div key={l} className={cn('rounded-xl border p-3', a.ok === false && 'border-warning/60 bg-[#fff8ef]')}>
                <p className="text-sm font-medium">{l}</p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => setAns(l, { ok: true })} className={cn('flex min-h-11 items-center justify-center gap-1.5 rounded-lg border text-sm font-medium', a.ok === true ? 'border-success bg-success text-white' : 'bg-card')}>
                    <Check className="size-4" /> OK
                  </button>
                  <button type="button" onClick={() => setAns(l, { ok: false })} className={cn('flex min-h-11 items-center justify-center gap-1.5 rounded-lg border text-sm font-medium', a.ok === false ? 'border-warning bg-warning text-white' : 'bg-card')}>
                    <X className="size-4" /> Not OK
                  </button>
                </div>
                {a.ok === false && <Input className={`${inputCls} mt-2`} placeholder="What is wrong? (optional note)" value={a.note} onChange={(e) => setAns(l, { note: e.target.value })} />}
              </div>
            );
          })}
          <Field label="Overall note"><Textarea value={checkNote} onChange={(e) => setCheckNote(e.target.value)} /></Field>
          <Button className="h-12 w-full text-base" disabled={busy || !allAnswered} onClick={saveCheck}><ClipboardCheck className="size-4" /> Save quality control</Button>
          {!allAnswered && <p className="text-xs text-muted-foreground">Mark every point as OK or Not OK.</p>}
        </Section>
      ) : (
        <div className="rounded-xl border bg-card p-3 text-sm text-muted-foreground">The Team Leader performs the quality control and the final project acceptance.</div>
      )}

      <Section title="Previous checks">
        {quality.checks.length === 0 && <p className="text-sm text-muted-foreground">No quality control recorded yet.</p>}
        {quality.checks.map((c) => (
          <div key={c.id} className="rounded-xl border p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-medium">{fmtDateTime(c.createdAt)} · {c.checkedBy.name}</p>
              <Pill tone={c.passed ? 'green' : 'orange'}>{c.passed ? 'Passed' : 'Not OK'}</Pill>
            </div>
            <ul className="mt-2 space-y-1 text-sm">
              {c.items.map((i) => (
                <li key={i.label} className="flex items-start gap-1.5">
                  {i.ok ? <Check className="mt-0.5 size-4 shrink-0 text-success" /> : <X className="mt-0.5 size-4 shrink-0 text-warning" />}
                  <span>{i.label}{i.note ? <span className="text-muted-foreground"> — {i.note}</span> : null}</span>
                </li>
              ))}
            </ul>
            {c.note && <p className="mt-2 text-xs text-muted-foreground">{c.note}</p>}
          </div>
        ))}
      </Section>

      <Section title="Report defect / complaint / follow-up work" hint="Goes to the Operational Manager.">
        <Field label="Type">
          <NativeSelect className="h-11" value={issueType} onChange={(e) => setIssueType(e.target.value as IssueType)}>
            {(Object.keys(ISSUE_TYPE_LABEL) as IssueType[]).map((t) => <option key={t} value={t}>{ISSUE_TYPE_LABEL[t]}</option>)}
          </NativeSelect>
        </Field>
        <Field label="Description"><Textarea value={issueText} onChange={(e) => setIssueText(e.target.value)} className="min-h-20" /></Field>
        <Button className="h-12 w-full" disabled={busy || issueText.trim().length < 3} onClick={reportIssue}><Send className="size-4" /> Report</Button>
        {quality.issues.length > 0 && (
          <ul className="space-y-2 pt-1">
            {quality.issues.map((i) => (
              <li key={i.id} className="rounded-xl border p-3 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">{ISSUE_TYPE_LABEL[i.type]}</span>
                  <Pill tone={toneOf(i.status)}>{i.status === 'OPEN' ? 'Open' : 'Resolved'}</Pill>
                </div>
                <p className="mt-1">{i.description}</p>
                <p className="mt-1 text-xs text-muted-foreground">{i.reportedBy.name} · {fmtDateTime(i.createdAt)}</p>
              </li>
            ))}
          </ul>
        )}
      </Section>

      {quality.acceptance ? (
        <Section title="Final project acceptance">
          <div className="flex items-start gap-2 rounded-xl bg-[#e3f1e8] p-3 text-sm text-[#1f6b43]">
            <CheckCircle2 className="mt-0.5 size-5 shrink-0" />
            <div>
              <p className="font-semibold">Accepted by {quality.acceptance.acceptedBy}</p>
              <p>{fmtDateTime(quality.acceptance.acceptedAt)}{quality.acceptance.hasSignature ? ' · signed' : ''}</p>
              {quality.acceptance.remarks && <p className="mt-1">Remarks: {quality.acceptance.remarks}</p>}
            </div>
          </div>
        </Section>
      ) : leader ? (
        <Section title="Final project acceptance" hint="The customer accepts the finished project with their signature.">
          <Field label="Customer name"><Input className={inputCls} value={accName} onChange={(e) => setAccName(e.target.value)} /></Field>
          <Field label="Remarks"><Textarea value={accRemarks} onChange={(e) => setAccRemarks(e.target.value)} /></Field>
          <SignaturePad onChange={setAccSig} />
          <Button className="h-12 w-full text-base" disabled={busy || !accName.trim() || !accSig} onClick={accept}><CheckCircle2 className="size-4" /> Accept project</Button>
        </Section>
      ) : null}
    </div>
  );
}
