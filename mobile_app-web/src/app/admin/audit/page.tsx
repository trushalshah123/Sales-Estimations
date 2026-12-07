'use client';

import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { ErrorNote, Field, Loading, NativeSelect, PageHeader, Pill, EmptyState } from '@/components/shared';
import { Section, TABLE_WRAP, TD, TH, diffKeys, short } from '@/components/admin/common';
import { useApi } from '@/lib/hooks';
import { ROLE_LABEL, fmtDateTime } from '@/lib/format';
import type { AuditLogDto } from '@/lib/types';

const ENTITIES = ['TimeEntry', 'WorkReport', 'AdditionalWork', 'User', 'Setting'];

function Diff({ a }: { a: AuditLogDto }) {
  const rows = diffKeys(a.before, a.after);
  if (!rows.length) return <span className="text-muted-foreground">–</span>;
  return (
    <ul className="space-y-0.5 font-mono text-xs">
      {rows.map((r) => (
        <li key={r.key} className="flex flex-wrap items-center gap-1">
          <span className="font-semibold">{r.key}:</span>
          <span className="rounded bg-[#fde4e1] px-1 text-[#a1241b]">{short(r.from)}</span>
          <ArrowRight className="size-3 text-muted-foreground" />
          <span className="rounded bg-[#e3f1e8] px-1 text-[#1f6b43]">{short(r.to)}</span>
        </li>
      ))}
    </ul>
  );
}

export default function AuditPage() {
  const [entity, setEntity] = useState('');
  const [source, setSource] = useState('');
  const qs = new URLSearchParams();
  if (entity) qs.set('entity', entity);
  if (source) qs.set('source', source);
  const { data, error, loading, reload } = useApi<AuditLogDto[]>(`/audit${qs.size ? `?${qs}` : ''}`);

  return (
    <div>
      <PageHeader title="Audit log" subtitle="Who changed what and when, including AI actions (last 200 entries)" />
      <Section title="Entries" actions={
        <div className="flex gap-2">
          <Field label="Entity" className="w-40"><NativeSelect value={entity} onChange={(e) => setEntity(e.target.value)}><option value="">All</option>{ENTITIES.map((x) => <option key={x}>{x}</option>)}</NativeSelect></Field>
          <Field label="Source" className="w-32"><NativeSelect value={source} onChange={(e) => setSource(e.target.value)}><option value="">All</option><option>USER</option><option>AI</option><option>SYSTEM</option></NativeSelect></Field>
        </div>
      }>
        {loading && !data ? <Loading /> : error ? <ErrorNote message={error} onRetry={reload} /> : !(data ?? []).length ? <EmptyState title="No audit entries" /> : (
          <div className={TABLE_WRAP}>
            <table className="w-full min-w-[820px] text-sm">
              <thead className="bg-muted/50"><tr><th className={TH}>Time</th><th className={TH}>Actor</th><th className={TH}>Entity</th><th className={TH}>Action</th><th className={TH}>Before → after</th><th className={TH}>Source</th></tr></thead>
              <tbody>
                {(data ?? []).map((a) => (
                  <tr key={a.id} className="border-t align-top">
                    <td className={`${TD} whitespace-nowrap tabular-nums`}>{fmtDateTime(a.createdAt)}</td>
                    <td className={TD}>{a.actor ? <>{a.actor.name}<div className="text-xs text-muted-foreground">{ROLE_LABEL[a.actor.role]}</div></> : <span className="text-muted-foreground">System</span>}</td>
                    <td className={TD}>{a.entity}</td>
                    <td className={`${TD} whitespace-nowrap`}>{a.action}</td>
                    <td className={TD}><Diff a={a} /></td>
                    <td className={TD}>{a.source === 'AI' ? <Pill tone="moss">AI</Pill> : <Pill tone={a.source === 'SYSTEM' ? 'blue' : 'neutral'}>{a.source}</Pill>}</td>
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
