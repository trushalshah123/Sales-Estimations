'use client';

import { useState } from 'react';
import { Check, X } from 'lucide-react';
import { EmptyState, ErrorNote, Loading, PageHeader, Pill, toneOf } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { SegTabs, Section, TABLE_WRAP, TD, TH } from '@/components/manager/common';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/hooks';
import { ABSENCE_TYPE_LABEL, ADDITIONAL_STATUS_LABEL, TIME_TYPE_LABEL, fmtAgo, fmtDate, fmtDateTime, fmtTime } from '@/lib/format';
import type { AbsenceDto, AdditionalWorkDto, CorrectionDto } from '@/lib/types';

type Tab = 'absences' | 'corrections' | 'changeOrders';

function DecisionButtons({ busy, onDecide }: { busy: boolean; onDecide: (approve: boolean) => void }) {
  return (
    <div className="flex gap-2">
      <Button className="h-10" disabled={busy} onClick={() => onDecide(true)}><Check /> Approve</Button>
      <Button className="h-10" variant="outline" disabled={busy} onClick={() => onDecide(false)}><X /> Reject</Button>
    </div>
  );
}

function Absences() {
  const all = useApi<AbsenceDto[]>('/absences');
  const { run, busy } = useAction();
  const open = (all.data ?? []).filter((a) => a.status === 'REQUESTED');
  const history = (all.data ?? []).filter((a) => a.status !== 'REQUESTED');
  if (all.loading && !all.data) return <Loading />;
  if (all.error) return <ErrorNote message={all.error} onRetry={all.reload} />;
  return (
    <div className="space-y-4">
      <Section title="Requested absences">
        {!open.length ? <EmptyState title="No absence requests waiting" /> : (
          <ul className="divide-y">
            {open.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="font-medium">{a.user.name} <span className="text-xs font-normal text-muted-foreground">{a.user.team?.name ?? ''}</span></p>
                  <p className="text-sm">{ABSENCE_TYPE_LABEL[a.type]} · {fmtDate(a.from)} – {fmtDate(a.to)}</p>
                  {a.note && <p className="text-sm text-muted-foreground">{a.note}</p>}
                  <p className="text-xs text-muted-foreground">Requested {fmtAgo(a.createdAt)}</p>
                </div>
                <DecisionButtons busy={busy} onDecide={async (approve) => {
                  if ((await run(() => api.post(`/absences/${a.id}/decision`, { approve }), approve ? 'Absence approved' : 'Absence rejected')) !== undefined) all.reload();
                }} />
              </li>
            ))}
          </ul>
        )}
      </Section>
      <Section title="History">
        {!history.length ? <p className="text-sm text-muted-foreground">No decided absences.</p> : (
          <div className={TABLE_WRAP}>
            <table className="w-full min-w-[560px] text-sm">
              <thead className="bg-muted/50"><tr><th className={TH}>Employee</th><th className={TH}>Type</th><th className={TH}>Period</th><th className={TH}>Status</th><th className={TH}>Decided by</th></tr></thead>
              <tbody>
                {history.map((a) => (
                  <tr key={a.id} className="border-t">
                    <td className={`${TD} font-medium`}>{a.user.name}</td><td className={TD}>{ABSENCE_TYPE_LABEL[a.type]}</td>
                    <td className={`${TD} whitespace-nowrap`}>{fmtDate(a.from)} – {fmtDate(a.to)}</td>
                    <td className={TD}><Pill tone={toneOf(a.status)}>{a.status === 'APPROVED' ? 'Approved' : 'Rejected'}</Pill></td>
                    <td className={TD}>{a.decidedBy?.name ?? '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </div>
  );
}

function Corrections() {
  const list = useApi<CorrectionDto[]>('/time/corrections?status=REQUESTED');
  const { run, busy } = useAction();
  if (list.loading && !list.data) return <Loading />;
  if (list.error) return <ErrorNote message={list.error} onRetry={list.reload} />;
  return (
    <Section title="Time correction requests">
      {!(list.data ?? []).length ? <EmptyState title="No time corrections waiting" /> : (
        <ul className="divide-y">
          {(list.data ?? []).map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="font-medium">{c.requestedBy.name} <span className="text-xs font-normal text-muted-foreground">{c.timeEntry.project?.name ?? ''}</span></p>
                <p className="text-sm tabular-nums text-muted-foreground">
                  Recorded: {TIME_TYPE_LABEL[c.timeEntry.type]} {fmtDate(c.timeEntry.start)} {fmtTime(c.timeEntry.start)}–{c.timeEntry.end ? fmtTime(c.timeEntry.end) : 'open'}
                </p>
                <p className="text-sm tabular-nums">
                  Requested: {c.newType ? TIME_TYPE_LABEL[c.newType] : TIME_TYPE_LABEL[c.timeEntry.type]} {fmtDateTime(c.newStart)} – {fmtTime(c.newEnd)}
                </p>
                <p className="text-sm">Reason: {c.reason}</p>
              </div>
              <DecisionButtons busy={busy} onDecide={async (approve) => {
                if ((await run(() => api.post(`/time/corrections/${c.id}/decision`, { approve }), approve ? 'Correction approved' : 'Correction rejected')) !== undefined) list.reload();
              }} />
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function ChangeOrders() {
  const list = useApi<AdditionalWorkDto[]>('/additional-work');
  if (list.loading && !list.data) return <Loading />;
  if (list.error) return <ErrorNote message={list.error} onRetry={list.reload} />;
  return (
    <Section title="Change-order requests" subtitle="Overview only. Office Staff prepares and sends change-order requests; the customer approval is recorded on site or by the office.">
      {!(list.data ?? []).length ? <EmptyState title="No additional work reported" /> : (
        <div className={TABLE_WRAP}>
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-muted/50"><tr><th className={TH}>Number</th><th className={TH}>Project</th><th className={TH}>Description</th><th className={TH}>Est. hours</th><th className={TH}>Status</th><th className={TH}>Customer approval</th></tr></thead>
            <tbody>
              {(list.data ?? []).map((a) => (
                <tr key={a.id} className="border-t">
                  <td className={`${TD} font-medium tabular-nums`}>{a.number}</td>
                  <td className={TD}>{a.project.name}<div className="text-xs text-muted-foreground">{a.project.customerName}</div></td>
                  <td className={`${TD} max-w-64 truncate`}>{a.description}</td>
                  <td className={`${TD} tabular-nums`}>{a.estimatedHours ?? '–'}</td>
                  <td className={TD}><Pill tone={toneOf(a.status)}>{ADDITIONAL_STATUS_LABEL[a.status]}</Pill></td>
                  <td className={TD}>
                    {a.status === 'CUSTOMER_APPROVED' ? <span className="text-success">Approved by {a.customerApprovedBy}{a.customerDecisionAt ? `, ${fmtDate(a.customerDecisionAt)}` : ''}</span>
                      : a.status === 'REJECTED' ? <span className="text-destructive">Rejected</span> : <span className="text-muted-foreground">Pending</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Section>
  );
}

export default function ApprovalsPage() {
  const [tab, setTab] = useState<Tab>('absences');
  return (
    <div>
      <PageHeader title="Approvals" subtitle="Absences, time corrections and change-order requests" />
      <SegTabs<Tab> value={tab} onChange={setTab} tabs={[{ value: 'absences', label: 'Absences' }, { value: 'corrections', label: 'Time corrections' }, { value: 'changeOrders', label: 'Change orders' }]} />
      {tab === 'absences' && <Absences />}
      {tab === 'corrections' && <Corrections />}
      {tab === 'changeOrders' && <ChangeOrders />}
    </div>
  );
}
