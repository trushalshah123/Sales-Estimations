'use client';

import { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { ErrorNote, Field, Loading, PageHeader, Pill, toneOf } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Section, TABLE_WRAP, TD, TH } from '@/components/admin/common';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/hooks';
import { fmtDateTime } from '@/lib/format';
import type { AiActionType, AiInteractionDto, AiSettings } from '@/lib/types';

const ACTIONS: { value: AiActionType; label: string }[] = [
  { value: 'MATERIAL_REQUEST', label: 'Material request' },
  { value: 'OFFICE_TASK', label: 'Task for Office Staff' },
  { value: 'WORK_REPORT_DRAFT', label: 'Work report draft' },
  { value: 'CHANGE_ORDER', label: 'Change-order request (additional work)' },
  { value: 'DEFECT_REPORT', label: 'Defect report' },
  { value: 'TIME_INSUFFICIENT', label: 'Planned time insufficient' },
];
const eur = (cents: number) => `€${(cents / 100).toFixed(2)}`;
const STATUS_LABEL: Record<string, string> = { NONE: 'No action', PROPOSED: 'Proposed', CONFIRMED: 'Confirmed', CANCELLED: 'Cancelled' };

export default function AiPage() {
  const settings = useApi<AiSettings>('/admin/ai-settings');
  const log = useApi<AiInteractionDto[]>('/admin/ai-interactions');
  const { run, busy } = useAction();
  const [budget, setBudget] = useState('');
  const [allowed, setAllowed] = useState<string[]>([]);

  useEffect(() => {
    if (settings.data) {
      setBudget(String(settings.data.monthlyBudgetEur));
      setAllowed(settings.data.allowedActions);
    }
  }, [settings.data]);

  const s = settings.data;
  const spendEur = s ? s.monthSpendCents / 100 : 0;
  const pct = s && s.monthlyBudgetEur > 0 ? Math.min(100, (spendEur / s.monthlyBudgetEur) * 100) : 0;

  return (
    <div className="space-y-4">
      <PageHeader title="AI settings & usage" subtitle="Control the Assistant for Field Employees and Team Leaders" />
      <div className="flex items-start gap-3 rounded-xl border border-moss/30 bg-accent p-4 text-sm text-accent-foreground">
        <ShieldCheck className="mt-0.5 size-5 shrink-0" />
        <p>The AI never invents working hours, quantities, material consumption or customer approvals. Every AI action is a proposal the employee confirms, and it is logged.</p>
      </div>

      {settings.loading && !s ? <Loading /> : settings.error ? <ErrorNote message={settings.error} onRetry={settings.reload} /> : s && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Section title="Budget & usage">
            <dl className="space-y-1 text-sm">
              <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Model</dt><dd className="font-medium">{s.model}</dd></div>
              <p className="text-xs text-muted-foreground">Read-only: uses the existing GrünERP OpenAI integration.</p>
            </dl>
            <div className="mt-4">
              <div className="mb-1 flex justify-between text-sm"><span>Spend this month</span><span className="tabular-nums font-medium">{eur(s.monthSpendCents)} of €{s.monthlyBudgetEur.toFixed(2)}</span></div>
              <div className="h-3 overflow-hidden rounded-full bg-muted"><div className={`h-full rounded-full ${pct >= 90 ? 'bg-warning' : 'bg-moss'}`} style={{ width: `${pct}%` }} /></div>
              <p className="mt-1 text-xs text-muted-foreground tabular-nums">{s.monthInteractions} interactions this month</p>
            </div>
            <div className="mt-4 max-w-xs">
              <Field label="Monthly budget (EUR)"><Input type="number" min="0" step="1" value={budget} onChange={(e) => setBudget(e.target.value)} /></Field>
            </div>
          </Section>

          <Section title="Allowed AI actions" subtitle="Actions the Assistant may propose">
            <ul className="space-y-1">
              {ACTIONS.map((a) => (
                <li key={a.value}>
                  <label className="flex min-h-10 cursor-pointer items-center gap-3 rounded-md px-1 text-sm hover:bg-muted/50">
                    <Checkbox checked={allowed.includes(a.value)} onCheckedChange={(v) => setAllowed(v ? [...allowed, a.value] : allowed.filter((x) => x !== a.value))} />
                    {a.label}
                  </label>
                </li>
              ))}
            </ul>
            <Button className="mt-3 h-10" disabled={busy || budget === '' || Number(budget) < 0} onClick={async () => {
              if ((await run(() => api.put('/admin/ai-settings', { monthlyBudgetEur: Number(budget), allowedActions: allowed }), 'AI settings saved')) !== undefined) settings.reload();
            }}>Save settings</Button>
          </Section>
        </div>
      )}

      <Section title="AI interaction log" subtitle="Last 100 interactions">
        {log.loading && !log.data ? <Loading /> : log.error ? <ErrorNote message={log.error} onRetry={log.reload} /> : (
          <div className={TABLE_WRAP}>
            <table className="w-full min-w-[840px] text-sm">
              <thead className="bg-muted/50"><tr><th className={TH}>Time</th><th className={TH}>User</th><th className={TH}>Mode</th><th className={TH}>Input</th><th className={TH}>Intent</th><th className={TH}>Action</th><th className={`${TH} text-right`}>Cost</th></tr></thead>
              <tbody>
                {(log.data ?? []).map((i) => (
                  <tr key={i.id} className="border-t">
                    <td className={`${TD} whitespace-nowrap tabular-nums`}>{fmtDateTime(i.createdAt)}</td>
                    <td className={TD}>{i.user.name}</td>
                    <td className={TD}>{i.inputMode === 'VOICE' ? 'Voice' : 'Text'}</td>
                    <td className={`${TD} max-w-72 truncate`} title={i.input}>{i.input}</td>
                    <td className={`${TD} whitespace-nowrap`}>{i.intent}</td>
                    <td className={TD}><Pill tone={i.actionStatus === 'PROPOSED' ? 'orange' : toneOf(i.actionStatus)}>{STATUS_LABEL[i.actionStatus] ?? i.actionStatus}</Pill></td>
                    <td className={`${TD} text-right tabular-nums`}>{eur(i.costCents)}</td>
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
