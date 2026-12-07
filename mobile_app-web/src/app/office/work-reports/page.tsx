'use client';

import { FileCheck2 } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { FilterTabs, Panel } from '@/components/office/common';
import { EmptyState, ErrorNote, Loading, PageHeader, Pill, toneOf } from '@/components/shared';
import { Progress } from '@/components/ui/progress';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { fmtDate, fmtDateTime, REPORT_STATUS_LABEL } from '@/lib/format';
import { useApi } from '@/lib/hooks';
import type { ReportStatus, WorkReportSummary } from '@/lib/types';

type Filter = 'SUBMITTED' | 'RETURNED' | 'APPROVED' | 'ALL';

export default function WorkReportsPage() {
  const [filter, setFilter] = useState<Filter>('SUBMITTED');
  const { data, error, loading, reload } = useApi<WorkReportSummary[]>(`/work-reports${filter === 'ALL' ? '' : `?status=${filter}`}`);

  return (
    <div className="space-y-4">
      <PageHeader title="Work reports" subtitle="Review reports submitted by Team Leaders, correct quantities and transfer them to GrünERP." />
      <FilterTabs
        value={filter}
        onChange={setFilter}
        tabs={[
          { value: 'SUBMITTED', label: 'Submitted' },
          { value: 'RETURNED', label: 'Returned' },
          { value: 'APPROVED', label: 'Approved' },
          { value: 'ALL', label: 'All' },
        ]}
      />
      {error && <ErrorNote message={error} onRetry={reload} />}
      {loading && !data && <Loading />}
      {data && data.length === 0 && <EmptyState icon={<FileCheck2 className="size-6" />} title="No work reports here" hint="Nothing matches this filter right now." />}
      {data && data.length > 0 && (
        <Panel>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Number</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Project</TableHead>
                <TableHead>Team</TableHead>
                <TableHead>Submitted by</TableHead>
                <TableHead className="min-w-32">Progress</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data
                .filter((r) => r.status !== 'DRAFT')
                .map((r) => (
                  <TableRow key={r.id} className="cursor-pointer">
                    <TableCell className="font-medium">
                      <Link href={`/office/work-reports/${r.id}`} className="text-primary hover:underline">
                        {r.number}
                      </Link>
                    </TableCell>
                    <TableCell className="tabular-nums">{fmtDate(r.date)}</TableCell>
                    <TableCell>
                      <div className="font-medium">{r.project.name}</div>
                      <div className="text-xs text-muted-foreground">{r.project.erpNumber}</div>
                    </TableCell>
                    <TableCell>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="size-2.5 rounded-full" style={{ background: r.team.color }} />
                        {r.team.name}
                      </span>
                    </TableCell>
                    <TableCell>
                      {r.submittedBy.name}
                      {r.submittedAt && <div className="text-xs text-muted-foreground">{fmtDateTime(r.submittedAt)}</div>}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Progress value={r.progressPercent} className="w-20" />
                        <span className="text-xs tabular-nums">{Math.round(r.progressPercent)}%</span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Pill tone={toneOf(r.status)}>{REPORT_STATUS_LABEL[r.status as ReportStatus]}</Pill>
                    </TableCell>
                  </TableRow>
                ))}
            </TableBody>
          </Table>
        </Panel>
      )}
    </div>
  );
}
