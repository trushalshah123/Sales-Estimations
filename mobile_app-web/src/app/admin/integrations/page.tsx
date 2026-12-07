'use client';

import { useState } from 'react';
import { Bell, Bot, Database, Mail, RefreshCw, type LucideIcon } from 'lucide-react';
import { ErrorNote, Loading, PageHeader, Pill } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Section, TABLE_WRAP, TD, TH, short } from '@/components/admin/common';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/hooks';
import { fmtAgo, fmtDateTime } from '@/lib/format';
import type { IntegrationsDto } from '@/lib/types';

const ICONS: Record<string, LucideIcon> = { ERP: Database, AI: Bot, PUSH: Bell, EMAIL: Mail };

export default function IntegrationsPage() {
  const { data, error, loading, reload } = useApi<IntegrationsDto>('/admin/integrations');
  const { run, busy } = useAction();
  const [sync, setSync] = useState<{ employees: number; projects: number; materials: number; syncedAt: string } | null>(null);

  if (loading && !data) return <Loading />;
  if (error || !data) return <ErrorNote message={error ?? 'Could not load'} onRetry={reload} />;

  return (
    <div className="space-y-4">
      <PageHeader title="Integrations" subtitle="External systems connected to the Field app" />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {data.systems.map((s) => {
          const Icon = ICONS[s.system.toUpperCase()] ?? Database;
          return (
            <div key={s.system} className="rounded-xl border bg-card p-4 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="grid size-9 place-items-center rounded-lg bg-accent text-accent-foreground"><Icon className="size-4" /></span>
                <Pill tone="green">Mock connected</Pill>
              </div>
              <p className="mt-2 font-medium">{s.label}</p>
              <p className="text-xs text-muted-foreground">Last activity: {s.lastActivityAt ? fmtAgo(s.lastActivityAt) : 'none yet'}</p>
              <p className="mt-2 text-xs text-muted-foreground">Simulated in this POC; swappable for the real system behind the same interface.</p>
            </div>
          );
        })}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="GrünERP synchronization" subtitle="Employees, teams, projects, service positions and materials">
          <Button className="h-10" disabled={busy} onClick={async () => {
            const r = await run(() => api.post<{ employees: number; projects: number; materials: number; syncedAt: string }>('/admin/integrations/sync'), 'GrünERP sync finished');
            if (r) { setSync(r); reload(); }
          }}><RefreshCw className={busy ? 'animate-spin' : ''} /> Run GrünERP sync now</Button>
          {sync && (
            <p className="mt-3 rounded-lg bg-muted px-3 py-2 text-sm tabular-nums">
              Synced {sync.employees} employees, {sync.projects} projects, {sync.materials} materials at {fmtDateTime(sync.syncedAt)}.
            </p>
          )}
        </Section>
        <Section title="Location tracking">
          <label className="flex min-h-10 items-center justify-between gap-3 text-sm">
            <span className="font-medium">Store location at clock-in</span>
            <Switch checked={data.settings.locationTracking} disabled={busy} aria-label="Location tracking" onCheckedChange={async (v) => {
              if ((await run(() => api.put('/admin/settings', { locationTracking: v }), 'Setting saved')) !== undefined) reload();
            }} />
          </label>
          <p className="mt-2 text-xs text-muted-foreground">Location is stored only at clock-in, only with the employee&apos;s consent, and only during working time.</p>
        </Section>
      </div>

      <Section title="Integration log">
        <div className={TABLE_WRAP}>
          <table className="w-full min-w-[760px] text-sm">
            <thead className="bg-muted/50"><tr><th className={TH}>Time</th><th className={TH}>System</th><th className={TH}>Operation</th><th className={TH}>Reference</th><th className={TH}>Status</th><th className={TH}>Payload</th></tr></thead>
            <tbody>
              {data.logs.map((l) => (
                <tr key={l.id} className="border-t align-top">
                  <td className={`${TD} whitespace-nowrap tabular-nums`}>{fmtDateTime(l.createdAt)}</td>
                  <td className={TD}>{l.system}</td>
                  <td className={TD}>{l.operation}</td>
                  <td className={TD}>{l.reference ?? '–'}</td>
                  <td className={TD}><Pill tone={l.status === 'OK' || l.status === 'SUCCESS' ? 'green' : l.status === 'FAILED' || l.status === 'ERROR' ? 'red' : 'neutral'}>{l.status}</Pill></td>
                  <td className={`${TD} max-w-64 truncate font-mono text-xs`} title={short(l.payload)}>{short(l.payload).slice(0, 120)}</td>
                </tr>
              ))}
              {!data.logs.length && <tr><td className={TD} colSpan={6}>No log entries yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </Section>
    </div>
  );
}
