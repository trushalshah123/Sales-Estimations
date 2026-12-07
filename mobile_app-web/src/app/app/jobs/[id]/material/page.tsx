'use client';

import { useParams } from 'next/navigation';
import { useState } from 'react';
import { Plus, Send, Trash2 } from 'lucide-react';
import { MaterialRequestCard } from '@/components/field-b/material-request-card';
import { BackLink, Section, ToggleRow, inputCls } from '@/components/field-b/ui';
import { EmptyState, ErrorNote, Field, Loading, NativeSelect } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { api } from '@/lib/api';
import { fmtQty } from '@/lib/format';
import { useAction, useApi } from '@/lib/hooks';
import type { JobDetail, Material, MaterialRequestDto } from '@/lib/types';

type Row = { key: number; materialId: string; quantity: string };
let k = 0;

export default function MaterialRequestPage() {
  const { id: jobId } = useParams<{ id: string }>();
  const { data: job, error, loading, reload } = useApi<JobDetail>(`/jobs/${jobId}`);
  const { data: materials } = useApi<Material[]>('/materials');
  const reqs = useApi<MaterialRequestDto[]>('/material-requests');
  const { run, busy } = useAction();
  const [rows, setRows] = useState<Row[]>([{ key: ++k, materialId: '', quantity: '' }]);
  const [urgent, setUrgent] = useState(false);
  const [additional, setAdditional] = useState(false);
  const [note, setNote] = useState('');

  if (loading && !job) return <Loading />;
  if (error || !job) return <div className="p-4"><ErrorNote message={error ?? 'Job not found'} onRetry={reload} /></div>;

  const items = rows.map((r) => ({ materialId: r.materialId, quantity: parseFloat(r.quantity.replace(',', '.')) })).filter((i) => i.materialId && i.quantity > 0);
  const upd = (key: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const send = async () => {
    const r = await run(() => api.post('/material-requests', { projectId: job.project.id, items, urgent, isAdditional: additional, note: note.trim() || undefined }), 'Material request sent to the office');
    if (r) {
      setRows([{ key: ++k, materialId: '', quantity: '' }]);
      setUrgent(false); setAdditional(false); setNote('');
      void reqs.reload();
    }
  };
  const mine = (reqs.data ?? []).filter((r) => r.project.id === job.project.id);

  return (
    <div className="space-y-4">
      <div>
        <BackLink href={`/app/jobs/${job.id}`} label="Job" />
        <h1 className="text-xl font-semibold tracking-tight">Request material</h1>
        <p className="text-sm text-muted-foreground">{job.project.name}</p>
      </div>

      <Section title="Items">
        {rows.map((r) => {
          const mat = materials?.find((m) => m.id === r.materialId);
          return (
            <div key={r.key} className="space-y-2 rounded-xl border bg-background p-3">
              <NativeSelect className="h-11" value={r.materialId} onChange={(e) => upd(r.key, { materialId: e.target.value })}>
                <option value="">Select material…</option>
                {materials?.map((m) => <option key={m.id} value={m.id}>{m.name} — {m.unit}, stock {fmtQty(m.stockQty)}</option>)}
              </NativeSelect>
              <div className="flex items-center gap-2">
                <Input inputMode="decimal" className={`${inputCls} flex-1 tabular-nums`} placeholder="Quantity" value={r.quantity} onChange={(e) => upd(r.key, { quantity: e.target.value })} />
                {mat && <span className="w-14 text-sm text-muted-foreground">{mat.unit}</span>}
                {rows.length > 1 && (
                  <Button type="button" variant="outline" className="size-11" aria-label="Remove item" onClick={() => setRows(rows.filter((x) => x.key !== r.key))}><Trash2 className="size-4" /></Button>
                )}
              </div>
              {mat && <p className="text-xs text-muted-foreground tabular-nums">In stock: {fmtQty(mat.stockQty, mat.unit)}</p>}
            </div>
          );
        })}
        <Button type="button" variant="outline" className="h-11 w-full" onClick={() => setRows([...rows, { key: ++k, materialId: '', quantity: '' }])}><Plus className="size-4" /> Add item</Button>
        <ToggleRow checked={urgent} onChange={setUrgent} tone="warning" label="Urgent" hint="Needed on site as soon as possible" />
        <ToggleRow checked={additional} onChange={setAdditional} label="Additional material" hint="Not part of the planned material for this project" />
        <Field label="Note"><Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Delivery address, time, remarks…" /></Field>
        <Button className="h-12 w-full text-base" disabled={busy || items.length === 0} onClick={send}><Send className="size-4" /> Send material request</Button>
      </Section>

      <div>
        <h2 className="mb-2 text-sm font-semibold">Requests for this project</h2>
        {reqs.loading && !reqs.data ? <Loading /> : reqs.error ? <ErrorNote message={reqs.error} onRetry={reqs.reload} /> : mine.length === 0 ? <EmptyState title="No material requests yet" /> : (
          <div className="space-y-3">{mine.map((r) => <MaterialRequestCard key={r.id} r={r} />)}</div>
        )}
      </div>
    </div>
  );
}
