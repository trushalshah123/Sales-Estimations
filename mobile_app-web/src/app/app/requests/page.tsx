'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ChevronRight, Send } from 'lucide-react';
import { MaterialRequestCard } from '@/components/field-b/material-request-card';
import { Section } from '@/components/field-b/ui';
import { EmptyState, ErrorNote, Field, Loading, NativeSelect, PageHeader, Pill, toneOf } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { api } from '@/lib/api';
import { ADDITIONAL_CATEGORY_LABEL, ADDITIONAL_STATUS_LABEL, DEFECT_KIND_LABEL, DEFECT_STATUS_LABEL, fmtDateTime } from '@/lib/format';
import { useAction, useApi } from '@/lib/hooks';
import type { AdditionalWorkDto, DefectDto, DefectKind, MaterialRequestDto, MyResources } from '@/lib/types';
import { cn } from '@/lib/utils';

type Tab = 'material' | 'machinery' | 'additional';
const TABS: { id: Tab; label: string }[] = [
  { id: 'material', label: 'Material requests' },
  { id: 'machinery', label: 'Machinery & equipment' },
  { id: 'additional', label: 'Additional work' },
];

function MaterialTab() {
  const { data, error, loading, reload } = useApi<MaterialRequestDto[]>('/material-requests');
  if (loading && !data) return <Loading />;
  if (error || !data) return <ErrorNote message={error ?? 'Could not load'} onRetry={reload} />;
  if (!data.length) return <EmptyState title="No material requests" hint="Request material from a job: open the job and tap Request material." />;
  return <div className="space-y-3">{data.map((r) => <MaterialRequestCard key={r.id} r={r} />)}</div>;
}

function MachineryTab() {
  const { data, error, loading, reload } = useApi<DefectDto[]>('/defects');
  const res = useApi<MyResources>('/me/resources');
  const { run, busy } = useAction();
  const [kind, setKind] = useState<DefectKind>('DEFECTIVE_MACHINE');
  const [equipmentId, setEquipmentId] = useState('');
  const [itemName, setItemName] = useState('');
  const [description, setDescription] = useState('');

  const missing = kind === 'MISSING_TOOL';
  const valid = description.trim().length >= 3 && (missing ? itemName.trim().length > 0 : !!equipmentId);
  const send = async () => {
    const r = await run(
      () => api.post('/defects', missing ? { kind, itemName: itemName.trim(), description: description.trim() } : { kind, equipmentId, itemName: itemName.trim() || undefined, description: description.trim() }),
      'Problem reported to the Operational Manager',
    );
    if (r) { setDescription(''); setItemName(''); setEquipmentId(''); void reload(); }
  };

  return (
    <div className="space-y-4">
      <Section title="Report a problem">
        <Field label="Kind">
          <NativeSelect className="h-11" value={kind} onChange={(e) => setKind(e.target.value as DefectKind)}>
            {(Object.keys(DEFECT_KIND_LABEL) as DefectKind[]).map((k) => <option key={k} value={k}>{DEFECT_KIND_LABEL[k]}</option>)}
          </NativeSelect>
        </Field>
        {missing ? (
          <Field label="Missing tool"><Input className="h-11 text-base" value={itemName} onChange={(e) => setItemName(e.target.value)} placeholder="e.g. Rake, 25 m extension cable" /></Field>
        ) : (
          <Field label="Equipment">
            <NativeSelect className="h-11" value={equipmentId} onChange={(e) => setEquipmentId(e.target.value)}>
              <option value="">Select equipment…</option>
              {res.data?.equipment.map((e) => <option key={e.id} value={e.id}>{e.name}{e.serial ? ` (${e.serial})` : ''}</option>)}
            </NativeSelect>
          </Field>
        )}
        <Field label="Description"><Textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What is wrong?" className="min-h-20" /></Field>
        <Button className="h-12 w-full text-base" disabled={busy || !valid} onClick={send}><Send className="size-4" /> Report problem</Button>
      </Section>
      <div>
        <h2 className="mb-2 text-sm font-semibold">Reported problems</h2>
        {loading && !data ? <Loading /> : error || !data ? <ErrorNote message={error ?? 'Could not load'} onRetry={reload} /> : !data.length ? <EmptyState title="No problems reported" /> : (
          <div className="space-y-3">
            {data.map((d) => (
              <div key={d.id} className="rounded-2xl border bg-card p-4 shadow-xs">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-semibold">{DEFECT_KIND_LABEL[d.kind]}{d.equipment ? ` · ${d.equipment.name}` : d.itemName ? ` · ${d.itemName}` : ''}</p>
                  <Pill tone={toneOf(d.status)}>{DEFECT_STATUS_LABEL[d.status]}</Pill>
                </div>
                <p className="mt-1 text-sm">{d.description}</p>
                <p className="mt-1 text-xs text-muted-foreground">{d.reportedBy.name} · {fmtDateTime(d.createdAt)}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function AdditionalTab() {
  const { data, error, loading, reload } = useApi<AdditionalWorkDto[]>('/additional-work');
  if (loading && !data) return <Loading />;
  if (error || !data) return <ErrorNote message={error ?? 'Could not load'} onRetry={reload} />;
  if (!data.length) return <EmptyState title="No additional work reported" hint="Report additional work from a job." />;
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">Additional work is only approved after customer approval.</p>
      {data.map((a) => {
        const body = (
          <>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-semibold">{ADDITIONAL_CATEGORY_LABEL[a.category]}</p>
                <p className="text-xs text-muted-foreground">{a.number} · {a.project.name}</p>
              </div>
              <Pill tone={toneOf(a.status)}>{ADDITIONAL_STATUS_LABEL[a.status]}</Pill>
            </div>
            <p className="mt-1 line-clamp-2 text-sm">{a.description}</p>
            {a.job && <p className="mt-2 flex items-center text-sm font-medium text-moss">Open job <ChevronRight className="size-4" /></p>}
          </>
        );
        return a.job ? (
          <Link key={a.id} href={`/app/jobs/${a.job.id}/additional-work`} className="block rounded-2xl border bg-card p-4 shadow-xs">{body}</Link>
        ) : (
          <div key={a.id} className="rounded-2xl border bg-card p-4 shadow-xs">{body}</div>
        );
      })}
    </div>
  );
}

export default function RequestsPage() {
  const [tab, setTab] = useState<Tab>('material');
  return (
    <div className="space-y-4">
      <PageHeader title="Requests & problems" subtitle="Material, machinery and additional work" className="mb-0" />
      <div className="grid grid-cols-3 gap-1 rounded-xl bg-muted p-1" role="tablist">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)} className={cn('min-h-11 rounded-lg px-1 text-[13px] font-medium leading-tight transition', tab === t.id ? 'bg-card shadow-sm' : 'text-muted-foreground')}>
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'material' && <MaterialTab />}
      {tab === 'machinery' && <MachineryTab />}
      {tab === 'additional' && <AdditionalTab />}
    </div>
  );
}
