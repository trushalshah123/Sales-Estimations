'use client';

import { useEffect, useMemo, useState } from 'react';
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import { ErrorNote, Field, Loading, NativeSelect, PageHeader, Pill, EmptyState } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Section, TABLE_WRAP, TD, TH } from '@/components/manager/common';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/hooks';
import { CHECKLIST_CATEGORY_LABEL, fmtDateTime, fmtQty } from '@/lib/format';
import type { ChecklistCategory, ChecklistDto, ChecklistItem, ProjectSummary } from '@/lib/types';

const CATS = Object.keys(CHECKLIST_CATEGORY_LABEL) as ChecklistCategory[];
type Draft = { category: ChecklistCategory; name: string; quantity: string; unit: string };
const EMPTY: Draft = { category: 'MATERIAL', name: '', quantity: '1', unit: 'pcs' };

function CatSelect({ value, onChange }: { value: ChecklistCategory; onChange: (c: ChecklistCategory) => void }) {
  return (
    <NativeSelect value={value} onChange={(e) => onChange(e.target.value as ChecklistCategory)} aria-label="Category">
      {CATS.map((c) => <option key={c} value={c}>{CHECKLIST_CATEGORY_LABEL[c]}</option>)}
    </NativeSelect>
  );
}

function ItemRow({ item, onChanged }: { item: ChecklistItem; onChanged: () => void }) {
  const [edit, setEdit] = useState(false);
  const [d, setD] = useState<Draft>({ category: item.category, name: item.name, quantity: String(item.quantity), unit: item.unit });
  const { run, busy } = useAction();
  if (!edit)
    return (
      <tr className="border-t">
        <td className={TD}>{item.name}</td>
        <td className={`${TD} tabular-nums`}>{fmtQty(item.quantity)}</td>
        <td className={TD}>{item.unit}</td>
        <td className={`${TD} text-right whitespace-nowrap`}>
          <Button variant="ghost" size="icon" aria-label="Edit item" onClick={() => setEdit(true)}><Pencil /></Button>
          <Button variant="ghost" size="icon" aria-label="Delete item" disabled={busy} onClick={async () => { if ((await run(() => api.del(`/checklist-items/${item.id}`), 'Item deleted')) !== undefined) onChanged(); }}><Trash2 className="text-destructive" /></Button>
        </td>
      </tr>
    );
  return (
    <tr className="border-t bg-muted/40">
      <td className={TD}>
        <div className="flex flex-col gap-1.5">
          <CatSelect value={d.category} onChange={(category) => setD({ ...d, category })} />
          <Input value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} aria-label="Name" />
        </div>
      </td>
      <td className={TD}><Input className="w-20" type="number" min="0" step="any" value={d.quantity} onChange={(e) => setD({ ...d, quantity: e.target.value })} aria-label="Quantity" /></td>
      <td className={TD}><Input className="w-20" value={d.unit} onChange={(e) => setD({ ...d, unit: e.target.value })} aria-label="Unit" /></td>
      <td className={`${TD} text-right whitespace-nowrap`}>
        <Button size="icon" aria-label="Save item" disabled={busy || !d.name.trim()} onClick={async () => {
          const r = await run(() => api.patch(`/checklist-items/${item.id}`, { category: d.category, name: d.name.trim(), quantity: Number(d.quantity), unit: d.unit.trim() }), 'Item saved');
          if (r !== undefined) { setEdit(false); onChanged(); }
        }}><Check /></Button>
        <Button variant="ghost" size="icon" aria-label="Cancel" onClick={() => setEdit(false)}><X /></Button>
      </td>
    </tr>
  );
}

function ItemsEditor({ projectId }: { projectId: string }) {
  const items = useApi<ChecklistItem[]>(`/projects/${projectId}/checklist-items`);
  const [d, setD] = useState<Draft>(EMPTY);
  const { run, busy } = useAction();
  const grouped = useMemo(() => CATS.map((c) => ({ c, rows: (items.data ?? []).filter((i) => i.category === c) })).filter((g) => g.rows.length), [items.data]);

  return (
    <div className="space-y-4">
      {items.loading && !items.data ? <Loading /> : items.error ? <ErrorNote message={items.error} onRetry={items.reload} /> : !grouped.length ? (
        <EmptyState title="No checklist items yet" hint="Add the first item below." />
      ) : (
        grouped.map((g) => (
          <div key={g.c}>
            <h3 className="mb-1.5 text-sm font-semibold text-moss">{CHECKLIST_CATEGORY_LABEL[g.c]}</h3>
            <div className={TABLE_WRAP}>
              <table className="w-full min-w-[480px] text-sm">
                <thead className="bg-muted/50"><tr><th className={TH}>Item</th><th className={TH}>Quantity</th><th className={TH}>Unit</th><th className={TH} /></tr></thead>
                <tbody>{g.rows.map((i) => <ItemRow key={i.id + i.name + i.quantity + i.unit + i.category} item={i} onChanged={items.reload} />)}</tbody>
              </table>
            </div>
          </div>
        ))
      )}
      <form
        className="grid gap-3 rounded-lg border border-dashed p-3 sm:grid-cols-[1.2fr_1.5fr_90px_90px_auto] sm:items-end"
        onSubmit={async (e) => {
          e.preventDefault();
          const r = await run(() => api.post(`/projects/${projectId}/checklist-items`, { category: d.category, name: d.name.trim(), quantity: Number(d.quantity), unit: d.unit.trim() }), 'Item added');
          if (r !== undefined) { setD({ ...EMPTY, category: d.category }); items.reload(); }
        }}
      >
        <Field label="Category"><CatSelect value={d.category} onChange={(category) => setD({ ...d, category })} /></Field>
        <Field label="Name"><Input required value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} placeholder="e.g. Plate compactor" /></Field>
        <Field label="Quantity"><Input required type="number" min="0" step="any" value={d.quantity} onChange={(e) => setD({ ...d, quantity: e.target.value })} /></Field>
        <Field label="Unit"><Input required value={d.unit} onChange={(e) => setD({ ...d, unit: e.target.value })} /></Field>
        <Button type="submit" className="h-10" disabled={busy}><Plus /> Add item</Button>
      </form>
    </div>
  );
}

export default function ChecklistsPage() {
  const projects = useApi<ProjectSummary[]>('/projects');
  const today = useApi<ChecklistDto[]>('/checklists');
  const [pid, setPid] = useState('');
  useEffect(() => {
    if (!pid && projects.data?.length) setPid(projects.data[0].id);
  }, [projects.data, pid]);

  return (
    <div className="space-y-4">
      <PageHeader title="Loading checklists" subtitle="Prepare and adjust the loading checklist per project; check today's confirmations" />
      <Section title="Project loading checklist" actions={
        <div className="w-full sm:w-72">
          <NativeSelect value={pid} onChange={(e) => setPid(e.target.value)} aria-label="Project">
            {(projects.data ?? []).map((p) => <option key={p.id} value={p.id}>{p.erpNumber} · {p.name}</option>)}
          </NativeSelect>
        </div>
      }>
        {projects.error ? <ErrorNote message={projects.error} onRetry={projects.reload} /> : pid ? <ItemsEditor key={pid} projectId={pid} /> : <Loading />}
      </Section>

      <Section title="Today's checklists" subtitle="Per team: confirmation by the Team Leader and missing items">
        {today.loading && !today.data ? <Loading /> : today.error ? <ErrorNote message={today.error} onRetry={today.reload} /> : (
          <div className="grid gap-3 md:grid-cols-2">
            {(today.data ?? []).map((c) => {
              const missing = c.entries.filter((e) => e.status === 'MISSING');
              const pending = c.entries.filter((e) => e.status === 'PENDING').length;
              return (
                <div key={c.id} className="rounded-lg border p-3" style={{ borderTopColor: c.team.color, borderTopWidth: 3 }}>
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-medium">{c.team.name}</p>
                    <Pill tone={c.status === 'CONFIRMED' ? 'green' : 'orange'}>{c.status === 'CONFIRMED' ? 'Confirmed' : 'Open'}</Pill>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {c.entries.length} items · {pending} pending
                    {c.confirmedBy && c.confirmedAt ? ` · confirmed by ${c.confirmedBy.name}, ${fmtDateTime(c.confirmedAt)}` : ''}
                  </p>
                  {missing.length > 0 ? (
                    <ul className="mt-2 space-y-1">
                      {missing.map((m) => (
                        <li key={m.id} className="rounded-md bg-[#fdecd9] px-2 py-1 text-sm text-[#9a4a0b]">
                          <b>Missing:</b> {m.name} ({fmtQty(m.quantity, m.unit)}){m.note ? ` – ${m.note}` : ''}
                        </li>
                      ))}
                    </ul>
                  ) : <p className="mt-2 text-sm text-muted-foreground">No missing items.</p>}
                </div>
              );
            })}
            {!(today.data ?? []).length && <EmptyState title="No checklists for today" />}
          </div>
        )}
      </Section>
    </div>
  );
}
