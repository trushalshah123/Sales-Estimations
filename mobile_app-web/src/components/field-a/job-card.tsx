'use client';

import Link from 'next/link';
import { AlertTriangle, ChevronRight, Clock, ListChecks, MapPin, User } from 'lucide-react';
import { Pill, toneOf } from '@/components/shared';
import { REPORT_STATUS_LABEL, fmtHours } from '@/lib/format';
import type { JobStatus, JobSummary } from '@/lib/types';
import { cn } from '@/lib/utils';

export const JOB_STATUS_LABEL: Record<JobStatus, string> = { SCHEDULED: 'Scheduled', IN_PROGRESS: 'In progress', DONE: 'Done' };

export function ChangedBanner({ note, className }: { note: string | null; className?: string }) {
  return (
    <div className={cn('flex items-start gap-2 rounded-lg border border-[#f6c99b] bg-[#fdecd9] px-3 py-2 text-sm text-[#7a3a08]', className)}>
      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />
      <div>
        <p className="font-semibold">Job changed</p>
        {note && <p>{note}</p>}
      </div>
    </div>
  );
}

export function JobCard({ job, compact }: { job: JobSummary; compact?: boolean }) {
  const changed = !!job.changedAt;
  return (
    <Link
      href={`/app/jobs/${job.id}`}
      className={cn('block rounded-2xl border bg-card p-4 shadow-xs transition active:scale-[0.99]', changed ? 'border-warning/60' : 'hover:border-primary/40')}
    >
      <div className="flex items-start gap-3">
        <div className="flex w-14 shrink-0 flex-col items-center rounded-xl bg-primary px-1 py-2 text-primary-foreground">
          <Clock className="size-3.5 opacity-80" />
          <span className="text-base font-semibold tabular-nums leading-tight">{job.startTime}</span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="font-semibold leading-snug">{job.project.name}</p>
            <ChevronRight className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
          </div>
          <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground">
            <MapPin className="size-3.5 shrink-0" /> <span className="truncate">{job.project.address}, {job.project.city}</span>
          </p>
          <p className="flex items-center gap-1 text-sm text-muted-foreground">
            <User className="size-3.5 shrink-0" /> <span className="truncate">{job.customer.name}</span>
          </p>
        </div>
      </div>
      {!compact && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <Pill tone={toneOf(job.status)}>{JOB_STATUS_LABEL[job.status]}</Pill>
          <Pill tone="neutral" className="tabular-nums">{fmtHours(job.plannedHours)} planned</Pill>
          <Pill tone="neutral"><ListChecks className="size-3" /> {job.positions.length} service position{job.positions.length === 1 ? '' : 's'}</Pill>
          <Pill tone={job.reportStatus ? toneOf(job.reportStatus) : 'neutral'}>
            Work report: {job.reportStatus ? REPORT_STATUS_LABEL[job.reportStatus] : 'not started'}
          </Pill>
        </div>
      )}
      {changed && <ChangedBanner note={job.changeNote} className="mt-3" />}
    </Link>
  );
}
