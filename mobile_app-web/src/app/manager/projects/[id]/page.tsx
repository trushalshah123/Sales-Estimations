'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, CheckCircle2, XCircle } from 'lucide-react';
import { AttachmentGrid, EmptyState, ErrorNote, Loading, NativeSelect, PageHeader, Pill, toneOf } from '@/components/shared';
import { HoursBar, MiniProgress, OVERRUN_LABEL, Section, TABLE_WRAP, TD, TH } from '@/components/manager/common';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/hooks';
import { ADDITIONAL_CATEGORY_LABEL, ADDITIONAL_STATUS_LABEL, ISSUE_TYPE_LABEL, REPORT_STATUS_LABEL, fmtDate, fmtDateTime, fmtDay, fmtHours, fmtQty } from '@/lib/format';
import type { AdditionalWorkDto, IssueStatus, ProjectDetail, QualityDto, WorkReportSummary } from '@/lib/types';

export default function ManagerProjectDetail() {
  const { id } = useParams<{ id: string }>();
  const project = useApi<ProjectDetail>(`/projects/${id}`);
  const quality = useApi<QualityDto>(`/projects/${id}/quality`);
  const reports = useApi<WorkReportSummary[]>(`/work-reports?projectId=${id}`);
  const additional = useApi<AdditionalWorkDto[]>(`/additional-work?projectId=${id}`);
  const { run, busy } = useAction();

  if (project.loading && !project.data) return <Loading />;
  if (project.error || !project.data) return <ErrorNote message={project.error ?? 'Project not found'} onRetry={project.reload} />;
  const p = project.data;
  const forecastStatus = p.overrun;

  return (
    <div className="space-y-4">
      <Link href="/manager/projects" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> All projects</Link>
      <PageHeader
        title={p.name}
        subtitle={`${p.erpNumber} · ${p.customer.name} · ${p.address}, ${p.city}`}
        actions={<><Pill tone={toneOf(p.status)}>{p.status === 'PLANNED' ? 'Planned' : p.status === 'ACTIVE' ? 'Active' : 'Completed'}</Pill><Pill tone={toneOf(p.overrun)}>{OVERRUN_LABEL[p.overrun]}</Pill></>}
      />
      <div className="grid gap-4 lg:grid-cols-3">
        <Section title="Overview" className="lg:col-span-1">
          <p className="text-sm text-muted-foreground">{p.description}</p>
          <dl className="mt-3 space-y-1 text-sm">
            <div className="flex justify-between"><dt className="text-muted-foreground">Period</dt><dd>{fmtDate(p.startDate)} – {fmtDate(p.endDate)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted-foreground">Contact</dt><dd>{p.customer.contactName}</dd></div>
            <div className="flex justify-between"><dt className="text-muted-foreground">Phone</dt><dd>{p.customer.phone}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Email</dt><dd className="truncate">{p.customer.email}</dd></div>
          </dl>
          <div className="mt-4 space-y-2">
            <div className="flex items-center gap-2"><MiniProgress value={p.progressPercent} /><span className="text-sm font-semibold tabular-nums">{Math.round(p.progressPercent)}%</span></div>
            <HoursBar planned={p.plannedHours} actual={p.actualHours} status={forecastStatus} />
            <p className="text-xs tabular-nums text-muted-foreground">Actual {fmtHours(p.actualHours)} of {fmtHours(p.plannedHours)} planned</p>
          </div>
        </Section>

        <Section title="Progress per service position" className="lg:col-span-2">
          <div className="space-y-3">
            {p.positions.map((s) => {
              const total = s.completedQty + s.remainingQty || s.plannedQty || 1;
              const st = s.actualHours >= s.plannedHours ? 'EXCEEDED' : s.actualHours >= s.plannedHours * 0.9 ? 'LIKELY' : 'OK';
              return (
                <div key={s.id} className="rounded-lg border p-3">
                  <p className="text-sm font-medium"><span className="text-muted-foreground">{s.posNo}</span> {s.title}</p>
                  <div className="mt-1.5 grid gap-3 sm:grid-cols-2">
                    <div>
                      <MiniProgress value={(s.completedQty / total) * 100} />
                      <p className="mt-1 text-xs tabular-nums text-muted-foreground">Completed {fmtQty(s.completedQty, s.unit)} · remaining {fmtQty(s.remainingQty, s.unit)} · planned {fmtQty(s.plannedQty, s.unit)}</p>
                    </div>
                    <div>
                      <HoursBar planned={s.plannedHours} actual={s.actualHours} status={st} slim />
                      <p className="mt-1 text-xs tabular-nums text-muted-foreground">Actual {fmtHours(s.actualHours)} / planned {fmtHours(s.plannedHours)}</p>
                    </div>
                  </div>
                </div>
              );
            })}
            {!p.positions.length && <EmptyState title="No service positions" />}
          </div>
        </Section>
      </div>

      <Section title="Quality checks & issues" subtitle="Final acceptance, quality checks, defects, complaints, follow-up and unfinished work">
        {quality.loading && !quality.data ? <Loading /> : quality.error ? <ErrorNote message={quality.error} onRetry={quality.reload} /> : quality.data && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-medium">Final acceptance:</span>
              {quality.data.acceptance ? (
                <><Pill tone="green">Accepted</Pill><span className="text-muted-foreground">by {quality.data.acceptance.acceptedBy}, {fmtDateTime(quality.data.acceptance.acceptedAt)}{quality.data.acceptance.hasSignature ? ' · signed' : ''}{quality.data.acceptance.remarks ? ` · ${quality.data.acceptance.remarks}` : ''}</span></>
              ) : <Pill tone="orange">Not yet accepted</Pill>}
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              <div>
                <h3 className="mb-2 text-sm font-semibold text-moss">Quality checks</h3>
                {!quality.data.checks.length ? <p className="text-sm text-muted-foreground">No quality checks recorded.</p> : (
                  <ul className="space-y-2">
                    {quality.data.checks.map((c) => (
                      <li key={c.id} className="rounded-lg border p-3">
                        <div className="flex items-center justify-between gap-2">
                          <Pill tone={c.passed ? 'green' : 'red'}>{c.passed ? 'Passed' : 'Failed'}</Pill>
                          <span className="text-xs text-muted-foreground">{c.checkedBy.name} · {fmtDateTime(c.createdAt)}</span>
                        </div>
                        <ul className="mt-2 space-y-0.5 text-sm">
                          {c.items.map((it) => (
                            <li key={it.label} className="flex items-start gap-1.5">
                              {it.ok ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" /> : <XCircle className="mt-0.5 size-4 shrink-0 text-destructive" />}
                              <span>{it.label}{it.note ? <span className="text-muted-foreground"> – {it.note}</span> : null}</span>
                            </li>
                          ))}
                        </ul>
                        {c.note && <p className="mt-1 text-xs text-muted-foreground">{c.note}</p>}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div>
                <h3 className="mb-2 text-sm font-semibold text-moss">Issues</h3>
                {!quality.data.issues.length ? <p className="text-sm text-muted-foreground">No issues reported.</p> : (
                  <ul className="space-y-2">
                    {quality.data.issues.map((i) => (
                      <li key={i.id} className="rounded-lg border p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <Pill tone={i.status === 'OPEN' ? 'red' : 'green'}>{ISSUE_TYPE_LABEL[i.type]} · {i.status === 'OPEN' ? 'Open' : 'Resolved'}</Pill>
                          <NativeSelect className="h-9 w-32" value={i.status} disabled={busy} aria-label="Issue status" onChange={async (e) => {
                            if ((await run(() => api.patch(`/issues/${i.id}`, { status: e.target.value as IssueStatus }), 'Issue updated')) !== undefined) { quality.reload(); project.reload(); }
                          }}>
                            <option value="OPEN">Open</option>
                            <option value="RESOLVED">Resolved</option>
                          </NativeSelect>
                        </div>
                        <p className="mt-1.5 text-sm">{i.description}</p>
                        <p className="text-xs text-muted-foreground">{i.reportedBy.name} · {fmtDateTime(i.createdAt)}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        )}
      </Section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Material needs">
          {!p.materialNeeds.length ? <p className="text-sm text-muted-foreground">No material needs.</p> : (
            <ul className="divide-y text-sm">
              {p.materialNeeds.map((n) => <li key={n.id} className="flex justify-between gap-2 py-2"><span>{n.material.name}</span><span className="tabular-nums">{fmtQty(n.plannedQty, n.material.unit)} <span className="text-muted-foreground">(stock {fmtQty(n.material.stockQty, n.material.unit)})</span></span></li>)}
            </ul>
          )}
        </Section>
        <Section title="Equipment needs" actions={<Link href="/manager/materials" className="text-xs text-moss underline">Manage</Link>}>
          {!p.equipmentNeeds.length ? <p className="text-sm text-muted-foreground">No equipment needs.</p> : (
            <ul className="divide-y text-sm">
              {p.equipmentNeeds.map((n) => <li key={n.id} className="flex items-center justify-between gap-2 py-2"><span>{n.equipment.name} <span className="text-muted-foreground">· {fmtDay(n.date)}</span></span><Pill tone={n.equipment.status === 'AVAILABLE' ? 'green' : n.equipment.status === 'IN_USE' ? 'blue' : 'orange'}>{n.equipment.status.replace('_', ' ').toLowerCase()}</Pill></li>)}
            </ul>
          )}
        </Section>
      </div>

      <Section title="Attachments">
        {p.attachments.length ? <AttachmentGrid items={p.attachments} /> : <p className="text-sm text-muted-foreground">No attachments.</p>}
      </Section>

      <Section title="Work reports">
        {reports.loading && !reports.data ? <Loading /> : reports.error ? <ErrorNote message={reports.error} onRetry={reports.reload} /> : !(reports.data ?? []).length ? <p className="text-sm text-muted-foreground">No work reports yet.</p> : (
          <div className={TABLE_WRAP}>
            <table className="w-full min-w-[560px] text-sm">
              <thead className="bg-muted/50"><tr><th className={TH}>Number</th><th className={TH}>Date</th><th className={TH}>Team</th><th className={TH}>Progress</th><th className={TH}>Hours</th><th className={TH}>Status</th></tr></thead>
              <tbody>
                {(reports.data ?? []).map((r) => (
                  <tr key={r.id} className="border-t">
                    <td className={`${TD} font-medium tabular-nums`}>{r.number}</td><td className={TD}>{fmtDate(r.date)}</td><td className={TD}>{r.team.name}</td>
                    <td className={`${TD} tabular-nums`}>{Math.round(r.progressPercent)}%</td><td className={`${TD} tabular-nums`}>{fmtHours(r.actualHours)}</td>
                    <td className={TD}><Pill tone={toneOf(r.status)}>{REPORT_STATUS_LABEL[r.status]}</Pill></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <Section title="Additional work">
        {additional.loading && !additional.data ? <Loading /> : additional.error ? <ErrorNote message={additional.error} onRetry={additional.reload} /> : !(additional.data ?? []).length ? <p className="text-sm text-muted-foreground">No additional work reported.</p> : (
          <ul className="divide-y">
            {(additional.data ?? []).map((a) => (
              <li key={a.id} className="flex flex-wrap items-start justify-between gap-2 py-2.5">
                <div className="min-w-0">
                  <p className="text-sm font-medium">{a.number} · {ADDITIONAL_CATEGORY_LABEL[a.category]}</p>
                  <p className="text-sm text-muted-foreground">{a.description}</p>
                  <p className="text-xs text-muted-foreground">{a.estimatedHours != null ? `${fmtHours(a.estimatedHours)} estimated · ` : ''}{a.reportedBy.name} · {fmtDate(a.createdAt)}</p>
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
