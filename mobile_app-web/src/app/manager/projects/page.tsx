'use client';

import Link from 'next/link';
import { ErrorNote, Loading, PageHeader, Pill, toneOf } from '@/components/shared';
import { MiniProgress, OVERRUN_LABEL, TABLE_WRAP, TD, TH } from '@/components/manager/common';
import { useApi } from '@/lib/hooks';
import { fmtHours } from '@/lib/format';
import type { ProjectSummary } from '@/lib/types';


export default function ProjectsPage() {
  const { data, error, loading, reload } = useApi<ProjectSummary[]>('/projects');
  return (
    <div>
      <PageHeader title="Projects" subtitle="Progress and working hours across all projects" />
      {loading && !data ? <Loading /> : error ? <ErrorNote message={error} onRetry={reload} /> : (
        <div className={`${TABLE_WRAP} bg-card`}>
          <table className="w-full min-w-[900px] text-sm">
            <thead className="bg-muted/50">
              <tr><th className={TH}>ERP no.</th><th className={TH}>Project</th><th className={TH}>Customer</th><th className={TH}>City</th><th className={TH}>Status</th><th className={TH}>Progress</th><th className={TH}>Actual / planned</th><th className={TH}>Hours</th><th className={TH}>Open issues</th></tr>
            </thead>
            <tbody>
              {(data ?? []).map((p) => (
                <tr key={p.id} className="border-t hover:bg-muted/30">
                  <td className={`${TD} tabular-nums`}>{p.erpNumber}</td>
                  <td className={`${TD} font-medium`}><Link href={`/manager/projects/${p.id}`} className="text-moss underline-offset-2 hover:underline">{p.name}</Link></td>
                  <td className={TD}>{p.customerName}</td>
                  <td className={TD}>{p.city}</td>
                  <td className={TD}><Pill tone={toneOf(p.status)}>{p.status === 'PLANNED' ? 'Planned' : p.status === 'ACTIVE' ? 'Active' : 'Completed'}</Pill></td>
                  <td className={`${TD} min-w-32`}>
                    <div className="flex items-center gap-2"><MiniProgress value={p.progressPercent} /><span className="w-9 text-xs tabular-nums">{Math.round(p.progressPercent)}%</span></div>
                  </td>
                  <td className={`${TD} whitespace-nowrap tabular-nums`}>{fmtHours(p.actualHours)} / {fmtHours(p.plannedHours)}</td>
                  <td className={TD}><Pill tone={toneOf(p.overrun)}>{OVERRUN_LABEL[p.overrun]}</Pill></td>
                  <td className={`${TD} tabular-nums ${p.openIssues ? 'font-medium text-warning' : ''}`}>{p.openIssues}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
