'use client';

import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { ErrorNote, Field, Loading, NativeSelect, PageHeader, Pill, toneOf, EmptyState } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Section, TABLE_WRAP, TD, TH } from '@/components/manager/common';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/hooks';
import { DEFECT_KIND_LABEL, DEFECT_STATUS_LABEL, fmtDay, fmtQty, isoDay } from '@/lib/format';
import type { DefectDto, DefectStatus, EquipmentDto, EquipmentStatus, Material, UpcomingPlanning } from '@/lib/types';

const EQ_STATUS: Record<EquipmentStatus, string> = { AVAILABLE: 'Available', IN_USE: 'In use', DEFECTIVE: 'Defective', IN_REPAIR: 'In repair' };
const eqTone = (s: EquipmentStatus) => (s === 'IN_USE' ? 'blue' : toneOf(s));

function ProjectPlan({ u, materials, equipment, onChanged }: { u: UpcomingPlanning; materials: Material[]; equipment: EquipmentDto[]; onChanged: () => void }) {
  const { run, busy } = useAction();
  const [matId, setMatId] = useState('');
  const [qty, setQty] = useState('1');
  const [eqId, setEqId] = useState('');
  const [date, setDate] = useState(u.nextJobDate.slice(0, 10) || isoDay());
  const del = async (path: string, msg: string) => { if ((await run(() => api.del(path), msg)) !== undefined) onChanged(); };
  const anyShortage = u.materialNeeds.some((n) => n.shortage) || u.equipmentNeeds.some((n) => !n.available);

  return (
    <div className="rounded-lg border p-3 sm:p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-medium">{u.project.name} <span className="text-xs font-normal text-muted-foreground">{u.project.erpNumber}</span></p>
          <p className="text-xs text-muted-foreground">Next job {fmtDay(u.nextJobDate)} · {u.teams.map((t) => t.name).join(', ') || 'no team'}</p>
        </div>
        {anyShortage ? <Pill tone="orange">Attention needed</Pill> : <Pill tone="green">Ready</Pill>}
      </div>
      <div className="mt-3 grid gap-4 lg:grid-cols-2">
        <div>
          <h4 className="mb-1.5 text-sm font-semibold text-moss">Material requirements</h4>
          <ul className="space-y-1.5">
            {u.materialNeeds.map((n) => (
              <li key={n.id} className="flex items-center justify-between gap-2 text-sm">
                <span className="min-w-0 truncate">{n.material.name} <span className="tabular-nums text-muted-foreground">· {fmtQty(n.plannedQty, n.material.unit)} (stock {fmtQty(n.material.stockQty, n.material.unit)})</span></span>
                <span className="flex shrink-0 items-center gap-1">
                  <Pill tone={n.shortage ? 'orange' : 'green'}>{n.shortage ? 'Shortage' : 'In stock'}</Pill>
                  <Button variant="ghost" size="icon-sm" aria-label="Delete material need" disabled={busy} onClick={() => del(`/material-needs/${n.id}`, 'Material need removed')}><Trash2 className="text-destructive" /></Button>
                </span>
              </li>
            ))}
            {!u.materialNeeds.length && <li className="text-sm text-muted-foreground">No material needs.</li>}
          </ul>
          <form className="mt-2 flex flex-wrap items-end gap-2" onSubmit={async (e) => {
            e.preventDefault();
            if ((await run(() => api.post(`/projects/${u.project.id}/material-needs`, { materialId: matId, plannedQty: Number(qty) }), 'Material need added')) !== undefined) { setMatId(''); onChanged(); }
          }}>
            <Field label="Material" className="min-w-40 flex-1">
              <NativeSelect required value={matId} onChange={(e) => setMatId(e.target.value)}>
                <option value="">Select material…</option>
                {materials.map((m) => <option key={m.id} value={m.id}>{m.name} ({m.unit})</option>)}
              </NativeSelect>
            </Field>
            <Field label="Qty" className="w-24"><Input required type="number" min="0.01" step="any" value={qty} onChange={(e) => setQty(e.target.value)} /></Field>
            <Button type="submit" className="h-10" disabled={busy}><Plus /> Add</Button>
          </form>
        </div>
        <div>
          <h4 className="mb-1.5 text-sm font-semibold text-moss">Equipment requirements</h4>
          <ul className="space-y-1.5">
            {u.equipmentNeeds.map((n) => (
              <li key={n.id} className="flex items-center justify-between gap-2 text-sm">
                <span className="min-w-0 truncate">{n.equipment.name} <span className="text-muted-foreground">· {fmtDay(n.date)}</span></span>
                <span className="flex shrink-0 items-center gap-1">
                  <Pill tone={n.available ? 'green' : 'orange'}>{n.available ? 'Available' : 'Not available'}</Pill>
                  <Button variant="ghost" size="icon-sm" aria-label="Delete equipment need" disabled={busy} onClick={() => del(`/equipment-needs/${n.id}`, 'Equipment need removed')}><Trash2 className="text-destructive" /></Button>
                </span>
              </li>
            ))}
            {!u.equipmentNeeds.length && <li className="text-sm text-muted-foreground">No equipment needs.</li>}
          </ul>
          <form className="mt-2 flex flex-wrap items-end gap-2" onSubmit={async (e) => {
            e.preventDefault();
            if ((await run(() => api.post(`/projects/${u.project.id}/equipment-needs`, { equipmentId: eqId, date }), 'Equipment need added')) !== undefined) { setEqId(''); onChanged(); }
          }}>
            <Field label="Equipment" className="min-w-40 flex-1">
              <NativeSelect required value={eqId} onChange={(e) => setEqId(e.target.value)}>
                <option value="">Select equipment…</option>
                {equipment.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </NativeSelect>
            </Field>
            <Field label="Date" className="w-40"><Input required type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
            <Button type="submit" className="h-10" disabled={busy}><Plus /> Add</Button>
          </form>
        </div>
      </div>
    </div>
  );
}

export default function MaterialsPage() {
  const upcoming = useApi<UpcomingPlanning[]>('/planning/upcoming');
  const materials = useApi<Material[]>('/materials');
  const equipment = useApi<EquipmentDto[]>('/equipment');
  const defects = useApi<DefectDto[]>('/defects');
  const { run, busy } = useAction();

  return (
    <div className="space-y-4">
      <PageHeader title="Material & equipment" subtitle="Requirements for upcoming projects, equipment availability and defect reports" />
      <Section title="Upcoming projects (14 days)">
        {upcoming.loading && !upcoming.data ? <Loading /> : upcoming.error ? <ErrorNote message={upcoming.error} onRetry={upcoming.reload} /> : !(upcoming.data ?? []).length ? <EmptyState title="No jobs in the next 14 days" /> : (
          <div className="space-y-3">
            {(upcoming.data ?? []).map((u) => (
              <ProjectPlan key={u.project.id} u={u} materials={materials.data ?? []} equipment={equipment.data ?? []} onChanged={() => { upcoming.reload(); equipment.reload(); }} />
            ))}
          </div>
        )}
      </Section>

      <Section title="Equipment availability">
        {equipment.loading && !equipment.data ? <Loading /> : equipment.error ? <ErrorNote message={equipment.error} onRetry={equipment.reload} /> : (
          <div className={TABLE_WRAP}>
            <table className="w-full min-w-[640px] text-sm">
              <thead className="bg-muted/50"><tr><th className={TH}>Name</th><th className={TH}>Kind</th><th className={TH}>Team</th><th className={TH}>Status</th><th className={TH}>Open defects</th><th className={TH}>Change status</th></tr></thead>
              <tbody>
                {(equipment.data ?? []).map((e) => (
                  <tr key={e.id} className="border-t">
                    <td className={`${TD} font-medium`}>{e.name}</td>
                    <td className={TD}>{e.kind === 'MACHINE' ? 'Machine' : 'Tool'}</td>
                    <td className={TD}>{e.team?.name ?? '–'}</td>
                    <td className={TD}><Pill tone={eqTone(e.status)}>{EQ_STATUS[e.status]}</Pill></td>
                    <td className={`${TD} tabular-nums ${e.openDefects ? 'font-medium text-warning' : ''}`}>{e.openDefects}</td>
                    <td className={TD}>
                      <NativeSelect className="h-9 w-36" value={e.status} disabled={busy} aria-label={`Status of ${e.name}`} onChange={async (ev) => {
                        if ((await run(() => api.patch(`/equipment/${e.id}`, { status: ev.target.value }), 'Equipment status updated')) !== undefined) equipment.reload();
                      }}>
                        {(Object.keys(EQ_STATUS) as EquipmentStatus[]).map((s) => <option key={s} value={s}>{EQ_STATUS[s]}</option>)}
                      </NativeSelect>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <Section title="Defect reports">
        {defects.loading && !defects.data ? <Loading /> : defects.error ? <ErrorNote message={defects.error} onRetry={defects.reload} /> : !(defects.data ?? []).length ? <EmptyState title="No defect reports" /> : (
          <ul className="divide-y">
            {(defects.data ?? []).map((d) => (
              <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="font-medium">{d.equipment?.name ?? d.itemName ?? 'Item'} <span className="text-xs font-normal text-muted-foreground">· {DEFECT_KIND_LABEL[d.kind]}</span></p>
                  <p className="text-sm text-muted-foreground">{d.description}</p>
                  <p className="text-xs text-muted-foreground">{d.reportedBy.name} · {fmtDay(d.createdAt)}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Pill tone={toneOf(d.status)}>{DEFECT_STATUS_LABEL[d.status]}</Pill>
                  <NativeSelect className="h-9 w-32" value={d.status} disabled={busy} aria-label="Defect status" onChange={async (ev) => {
                    if ((await run(() => api.patch(`/defects/${d.id}`, { status: ev.target.value }), 'Defect status updated')) !== undefined) { defects.reload(); equipment.reload(); upcoming.reload(); }
                  }}>
                    {(Object.keys(DEFECT_STATUS_LABEL) as DefectStatus[]).map((s) => <option key={s} value={s}>{DEFECT_STATUS_LABEL[s]}</option>)}
                  </NativeSelect>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}
