'use client';

import { AlertTriangle, Package, Truck, X } from 'lucide-react';
import { useState } from 'react';
import { FilterTabs, Panel } from '@/components/office/common';
import { EmptyState, ErrorNote, Loading, NativeSelect, PageHeader, Pill, toneOf } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api } from '@/lib/api';
import { DEFECT_KIND_LABEL, DEFECT_STATUS_LABEL, fmtAgo, fmtQty, MATERIAL_STATUS_LABEL, TASK_TYPE_LABEL } from '@/lib/format';
import { useAction, useApi } from '@/lib/hooks';
import type { DefectDto, DefectStatus, MaterialRequestDto, MaterialRequestStatus, TaskDto, TaskStatus } from '@/lib/types';

type Tab = 'materials' | 'tasks' | 'defects';

export default function RequestsPage() {
  const [tab, setTab] = useState<Tab>('materials');
  return (
    <div className="space-y-4">
      <PageHeader title="Requests & tasks" subtitle="Material requests, tasks created from the field and machinery or equipment defects." />
      <FilterTabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'materials', label: 'Material requests' },
          { value: 'tasks', label: 'Tasks' },
          { value: 'defects', label: 'Machinery & equipment defects' },
        ]}
      />
      {tab === 'materials' && <Materials />}
      {tab === 'tasks' && <Tasks />}
      {tab === 'defects' && <Defects />}
    </div>
  );
}

function Materials() {
  const { data, error, loading, reload } = useApi<MaterialRequestDto[]>('/material-requests');
  const { run, busy } = useAction();
  const setStatus = async (m: MaterialRequestDto, status: MaterialRequestStatus, msg: string) => {
    const r = await run(() => api.patch(`/material-requests/${m.id}`, { status }), msg);
    if (r !== undefined) void reload();
  };
  if (error) return <ErrorNote message={error} onRetry={reload} />;
  if (loading && !data) return <Loading />;
  if (!data?.length) return <EmptyState icon={<Package className="size-6" />} title="No material requests" />;
  const sorted = [...data].sort((a, b) => Number(b.status === 'REQUESTED') - Number(a.status === 'REQUESTED') || Number(b.urgent) - Number(a.urgent) || b.createdAt.localeCompare(a.createdAt));
  return (
    <Panel>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Number</TableHead>
            <TableHead>Project</TableHead>
            <TableHead>Requested by</TableHead>
            <TableHead>Items</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {sorted.map((m) => (
            <TableRow key={m.id}>
              <TableCell className="align-top">
                <div className="font-medium">{m.number}</div>
                <div className="text-xs text-muted-foreground">{fmtAgo(m.createdAt)}</div>
                {m.urgent && <Pill tone="orange"><AlertTriangle className="size-3" /> Urgent</Pill>}
                {m.isAdditional && <div className="mt-1"><Pill tone="moss">Additional</Pill></div>}
              </TableCell>
              <TableCell className="align-top">{m.project.name}<div className="text-xs text-muted-foreground">{m.project.erpNumber}</div></TableCell>
              <TableCell className="align-top">{m.requestedBy.name}</TableCell>
              <TableCell className="whitespace-normal align-top">
                <ul className="space-y-0.5">
                  {m.items.map((i) => <li key={i.id}><span className="tabular-nums">{fmtQty(i.quantity, i.material.unit)}</span> {i.material.name}</li>)}
                </ul>
                {m.note && <p className="mt-1 text-xs italic text-muted-foreground">{m.note}</p>}
              </TableCell>
              <TableCell className="align-top">
                <Pill tone={toneOf(m.status)}>{MATERIAL_STATUS_LABEL[m.status]}</Pill>
                {m.erpPurchaseRef && <div className="mt-1 text-xs text-muted-foreground">GrünERP purchase request <b className="text-foreground">{m.erpPurchaseRef}</b></div>}
              </TableCell>
              <TableCell className="align-top">
                <div className="flex flex-wrap justify-end gap-2">
                  {m.status === 'REQUESTED' && (
                    <>
                      <Button className="h-9" disabled={busy} onClick={() => setStatus(m, 'ORDERED', 'Purchase request created in GrünERP')}>Create purchase request in GrünERP</Button>
                      <Button variant="destructive" className="h-9" disabled={busy} onClick={() => setStatus(m, 'REJECTED', 'Request rejected')}><X /> Reject</Button>
                    </>
                  )}
                  {m.status === 'ORDERED' && (
                    <Button variant="outline" className="h-9" disabled={busy} onClick={() => setStatus(m, 'DELIVERED', 'Marked as delivered')}><Truck /> Mark delivered</Button>
                  )}
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Panel>
  );
}

const TASK_STATUS: Record<TaskStatus, string> = { OPEN: 'Open', IN_PROGRESS: 'In progress', DONE: 'Done' };

function Tasks() {
  const [status, setStatus] = useState<'ALL' | TaskStatus>('OPEN');
  const { data, error, loading, reload } = useApi<TaskDto[]>(`/tasks${status === 'ALL' ? '' : `?status=${status}`}`);
  const { run, busy } = useAction();
  const change = async (t: TaskDto, s: TaskStatus) => {
    const r = await run(() => api.patch(`/tasks/${t.id}`, { status: s }), `Task set to ${TASK_STATUS[s].toLowerCase()}`);
    if (r !== undefined) void reload();
  };
  return (
    <div className="space-y-3">
      <FilterTabs value={status} onChange={setStatus} tabs={[{ value: 'OPEN', label: 'Open' }, { value: 'IN_PROGRESS', label: 'In progress' }, { value: 'DONE', label: 'Done' }, { value: 'ALL', label: 'All' }]} />
      {error && <ErrorNote message={error} onRetry={reload} />}
      {loading && !data && <Loading />}
      {data && !data.length && <EmptyState icon={<Package className="size-6" />} title="No tasks" />}
      {data && data.length > 0 && (
        <Panel>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Type</TableHead>
                <TableHead>Title</TableHead>
                <TableHead>Project</TableHead>
                <TableHead>Created by</TableHead>
                <TableHead>Created</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.map((t) => (
                <TableRow key={t.id}>
                  <TableCell className="align-top"><Pill tone={t.type === 'OVERRUN' || t.type === 'MISSING_ITEM' ? 'orange' : 'neutral'}>{TASK_TYPE_LABEL[t.type]}</Pill></TableCell>
                  <TableCell className="max-w-80 whitespace-normal align-top">
                    <div className="font-medium">{t.title}</div>
                    {t.description && <div className="text-xs text-muted-foreground">{t.description}</div>}
                    {t.erpRef && <div className="text-xs">GrünERP {t.erpRef}</div>}
                  </TableCell>
                  <TableCell className="align-top">{t.project?.name ?? '-'}</TableCell>
                  <TableCell className="align-top">{t.createdBy?.name ?? 'System'}</TableCell>
                  <TableCell className="align-top text-muted-foreground">{fmtAgo(t.createdAt)}</TableCell>
                  <TableCell className="align-top">
                    <NativeSelect className="h-9 w-36" disabled={busy} value={t.status} onChange={(e) => change(t, e.target.value as TaskStatus)} aria-label={`Status of ${t.title}`}>
                      {(Object.keys(TASK_STATUS) as TaskStatus[]).map((s) => <option key={s} value={s}>{TASK_STATUS[s]}</option>)}
                    </NativeSelect>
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

function Defects() {
  const { data, error, loading, reload } = useApi<DefectDto[]>('/defects');
  const { run, busy } = useAction();
  const change = async (d: DefectDto, s: DefectStatus) => {
    const r = await run(() => api.patch(`/defects/${d.id}`, { status: s }), `Defect set to ${DEFECT_STATUS_LABEL[s].toLowerCase()}`);
    if (r !== undefined) void reload();
  };
  if (error) return <ErrorNote message={error} onRetry={reload} />;
  if (loading && !data) return <Loading />;
  if (!data?.length) return <EmptyState icon={<Package className="size-6" />} title="No defects reported" />;
  return (
    <Panel>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Kind</TableHead>
            <TableHead>Item</TableHead>
            <TableHead>Description</TableHead>
            <TableHead>Reported by</TableHead>
            <TableHead>Reported</TableHead>
            <TableHead>Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.map((d) => (
            <TableRow key={d.id}>
              <TableCell className="align-top">{DEFECT_KIND_LABEL[d.kind]}</TableCell>
              <TableCell className="align-top font-medium">{d.equipment?.name ?? d.itemName ?? '-'}</TableCell>
              <TableCell className="max-w-80 whitespace-normal align-top">{d.description}</TableCell>
              <TableCell className="align-top">{d.reportedBy.name}</TableCell>
              <TableCell className="align-top text-muted-foreground">{fmtAgo(d.createdAt)}</TableCell>
              <TableCell className="align-top">
                <div className="flex items-center gap-2">
                  <Pill tone={toneOf(d.status)}>{DEFECT_STATUS_LABEL[d.status]}</Pill>
                  <NativeSelect className="h-9 w-32" disabled={busy} value={d.status} onChange={(e) => change(d, e.target.value as DefectStatus)} aria-label="Change status">
                    {(Object.keys(DEFECT_STATUS_LABEL) as DefectStatus[]).map((s) => <option key={s} value={s}>{DEFECT_STATUS_LABEL[s]}</option>)}
                  </NativeSelect>
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Panel>
  );
}
