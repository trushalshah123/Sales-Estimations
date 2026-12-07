'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { AlertTriangle, ClipboardCheck, FilePlus2, FileText, Navigation, PackagePlus, Phone, Play, ShieldCheck } from 'lucide-react';
import { Bar } from '@/components/field-a/bar';
import { ChangedBanner, JOB_STATUS_LABEL } from '@/components/field-a/job-card';
import { AttachmentGrid, ErrorNote, Loading, Pill, toneOf } from '@/components/shared';
import { Button, buttonVariants } from '@/components/ui/button';
import { api } from '@/lib/api';
import { useMe } from '@/lib/auth';
import { ADDITIONAL_CATEGORY_LABEL, ADDITIONAL_STATUS_LABEL, REPORT_STATUS_LABEL, fmtDay, fmtHours, fmtQty } from '@/lib/format';
import { useAction, useApi } from '@/lib/hooks';
import type { JobDetail, JobSummary } from '@/lib/types';
import { cn } from '@/lib/utils';

const OVERRUN_LABEL = { OK: 'On plan', LIKELY: 'Planned hours likely to be exceeded', EXCEEDED: 'Planned hours exceeded' } as const;

function Section({ title, children, className }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn('rounded-2xl border bg-card p-4 shadow-xs', className)}>
      <h2 className="mb-2 text-sm font-semibold text-muted-foreground">{title}</h2>
      {children}
    </section>
  );
}

export default function JobDetailPage() {
  const { id } = useParams<{ id: string }>();
  const me = useMe();
  const leader = me.role === 'TEAM_LEADER';
  const { data: job, error, loading, reload, setData } = useApi<JobDetail>(`/jobs/${id}`);
  const { run, busy } = useAction();

  if (loading && !job) return <Loading />;
  if (error || !job) return <div className="p-4"><ErrorNote message={error ?? 'Job not found'} onRetry={reload} /></div>;

  const p = job.project;
  const first = job.positions[0];
  const att = (kinds: string[]) => job.attachments.filter((a) => kinds.includes(a.kind));
  const photos = att(['SITE_PHOTO']);
  const drawings = att(['DRAWING']);
  const docs = job.attachments.filter((a) => !['SITE_PHOTO', 'DRAWING'].includes(a.kind));
  const tone = p.overrun === 'EXCEEDED' ? 'destructive' : p.overrun === 'LIKELY' ? 'warning' : 'primary';

  const start = () =>
    run(async () => {
      if (leader) return api.post('/time/team/switch', { type: 'WORK', jobId: job.id, servicePositionId: first?.servicePositionId });
      return api.post('/time/clock-in', { type: 'WORK', jobId: job.id, servicePositionId: first?.servicePositionId });
    }, leader ? 'Team work started' : 'Work started');

  const setStatus = async (status: 'IN_PROGRESS' | 'DONE') => {
    const r = await run(() => api.patch<JobSummary>(`/jobs/${job.id}/status`, { status }), status === 'DONE' ? 'Job marked as done' : 'Job in progress');
    if (r) setData({ ...job, status: r.status });
  };

  const action = (href: string, icon: React.ReactNode, label: string) => (
    <Link href={href} className={cn(buttonVariants({ variant: 'outline' }), 'h-14 flex-col gap-1 text-[13px] leading-tight')}>
      {icon}
      {label}
    </Link>
  );

  return (
    <div className="space-y-4 p-4 pb-8">
      <header>
        <div className="flex flex-wrap items-center gap-1.5">
          <Pill tone={toneOf(job.status)}>{JOB_STATUS_LABEL[job.status]}</Pill>
          <span className="text-xs text-muted-foreground">{p.erpNumber}</span>
        </div>
        <h1 className="mt-1 text-xl font-semibold leading-snug tracking-tight">{p.name}</h1>
        <p className="text-sm text-muted-foreground">{fmtDay(job.date)} · starts {job.startTime}</p>
      </header>

      {job.changedAt && <ChangedBanner note={job.changeNote} />}

      <Button className="h-14 w-full text-base" onClick={start} disabled={busy}>
        <Play className="size-5" /> {leader ? 'Start team work here' : 'Start work here'}
      </Button>

      <div className="grid grid-cols-2 gap-2">
        {action(`/app/jobs/${job.id}/report`, <FileText className="size-5" />, job.reportStatus ? `Work report (${REPORT_STATUS_LABEL[job.reportStatus]})` : 'Work report')}
        {action(`/app/jobs/${job.id}/additional-work`, <FilePlus2 className="size-5" />, 'Report additional work')}
        {action(`/app/jobs/${job.id}/material`, <PackagePlus className="size-5" />, 'Request material')}
        {action(`/app/jobs/${job.id}/quality`, <ShieldCheck className="size-5" />, 'Quality & acceptance')}
      </div>

      {leader && (
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" className="h-12" disabled={busy || job.status === 'IN_PROGRESS' || job.status === 'DONE'} onClick={() => setStatus('IN_PROGRESS')}>Mark in progress</Button>
          <Button variant="outline" className="h-12" disabled={busy || job.status === 'DONE'} onClick={() => setStatus('DONE')}><ClipboardCheck className="size-4" /> Mark done</Button>
        </div>
      )}

      <Section title="Customer & address">
        <p className="font-medium">{job.customer.name}</p>
        {job.customer.contactName && <p className="text-sm text-muted-foreground">Contact: {job.customer.contactName}</p>}
        <p className="mt-1 text-sm">{p.address}, {p.city}</p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <a href={job.navigationUrl} target="_blank" rel="noreferrer" className={cn(buttonVariants(), 'h-12')}><Navigation className="size-4" /> Navigate</a>
          {job.customer.phone ? (
            <a href={`tel:${job.customer.phone.replace(/\s/g, '')}`} className={cn(buttonVariants({ variant: 'outline' }), 'h-12')}><Phone className="size-4" /> Call customer</a>
          ) : <span />}
        </div>
      </Section>

      <Section title="Planned working hours">
        <div className="flex items-end justify-between">
          <p className="text-2xl font-semibold tabular-nums">{fmtHours(job.plannedHours)}</p>
          <p className="text-xs text-muted-foreground">for this job</p>
        </div>
        <div className="mt-3">
          <div className="mb-1 flex items-center justify-between text-xs text-muted-foreground">
            <span>Planned-versus-actual (project)</span>
            <span className="tabular-nums">{fmtHours(p.actualHours)} / {fmtHours(p.plannedHours)}</span>
          </div>
          <Bar value={p.actualHours} max={p.plannedHours} tone={tone} />
          {p.overrun !== 'OK' && (
            <Pill tone={toneOf(p.overrun)} className="mt-2"><AlertTriangle className="size-3" /> {OVERRUN_LABEL[p.overrun]}</Pill>
          )}
        </div>
      </Section>

      <Section title="Service positions">
        {job.positions.length === 0 ? <p className="text-sm text-muted-foreground">No service positions.</p> : (
          <div className="-mx-1 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th className="px-1 pb-1.5 font-medium">Pos.</th>
                  <th className="px-1 pb-1.5 font-medium">Service</th>
                  <th className="px-1 pb-1.5 text-right font-medium">Qty</th>
                  <th className="px-1 pb-1.5 text-right font-medium">Hours</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {job.positions.map((x) => (
                  <tr key={x.servicePositionId} className="align-top">
                    <td className="px-1 py-2 font-mono text-xs">{x.posNo}</td>
                    <td className="px-1 py-2">{x.title}</td>
                    <td className="px-1 py-2 text-right tabular-nums whitespace-nowrap">{fmtQty(x.plannedQty, x.unit)}</td>
                    <td className="px-1 py-2 text-right tabular-nums whitespace-nowrap">{fmtHours(x.plannedHours)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      {job.specialInstructions && (
        <section className="rounded-2xl border-2 border-warning/60 bg-[#fdecd9] p-4">
          <h2 className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-[#9a4a0b]"><AlertTriangle className="size-4" /> Special instructions</h2>
          <p className="text-sm text-[#5c2d06] whitespace-pre-line">{job.specialInstructions}</p>
        </section>
      )}
      {job.customerRequirements && <Section title="Customer requirements"><p className="text-sm whitespace-pre-line">{job.customerRequirements}</p></Section>}
      {p.description && <Section title="Project description"><p className="text-sm whitespace-pre-line">{p.description}</p></Section>}

      <Section title={`Site photographs (${photos.length})`}>
        {photos.length ? <AttachmentGrid items={photos} /> : <p className="text-sm text-muted-foreground">No site photographs.</p>}
      </Section>
      <Section title={`Construction drawings (${drawings.length})`}>
        {drawings.length ? <AttachmentGrid items={drawings} /> : <p className="text-sm text-muted-foreground">No construction drawings.</p>}
      </Section>
      <Section title={`Documents (${docs.length})`}>
        {docs.length ? <AttachmentGrid items={docs} /> : <p className="text-sm text-muted-foreground">No documents.</p>}
      </Section>

      <Section title="Additional work for this job">
        {job.additionalWork.length === 0 ? <p className="text-sm text-muted-foreground">No additional work reported.</p> : (
          <ul className="divide-y">
            {job.additionalWork.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-2 py-2">
                <div className="min-w-0">
                  <p className="text-sm font-medium">{a.number}</p>
                  <p className="truncate text-xs text-muted-foreground">{ADDITIONAL_CATEGORY_LABEL[a.category]}</p>
                </div>
                <Pill tone={toneOf(a.status)}>{ADDITIONAL_STATUS_LABEL[a.status]}</Pill>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}
