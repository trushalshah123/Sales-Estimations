'use client';

import { Info, Truck, Users, Wrench } from 'lucide-react';
import { ErrorNote, Loading, NativeSelect, PageHeader } from '@/components/shared';
import { Switch } from '@/components/ui/switch';
import { Section, TABLE_WRAP, TD, TH } from '@/components/admin/common';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/hooks';
import { ROLE_LABEL } from '@/lib/format';
import type { AdminTeam, AdminUser, Lang } from '@/lib/types';

export default function AdminHome() {
  const teams = useApi<AdminTeam[]>('/admin/teams');
  const users = useApi<AdminUser[]>('/admin/users');
  const { run, busy } = useAction();

  const patch = async (id: string, body: Partial<Pick<AdminUser, 'language' | 'locationConsent' | 'active'>>) => {
    if ((await run(() => api.patch(`/admin/users/${id}`, body), 'Employee updated')) !== undefined) users.reload();
  };

  return (
    <div className="space-y-4">
      <PageHeader title="Employees & teams" />
      <div className="flex items-start gap-2 rounded-lg border border-[#bfd0ea] bg-[#e4ecf7] px-4 py-3 text-sm text-[#24497a]">
        <Info className="mt-0.5 size-4 shrink-0" />
        Employees, teams, roles and permissions are synchronized from GrünERP (read-only here).
      </div>

      <Section title="Teams">
        {teams.loading && !teams.data ? <Loading /> : teams.error ? <ErrorNote message={teams.error} onRetry={teams.reload} /> : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {(teams.data ?? []).map((t) => (
              <div key={t.id} className="rounded-lg border p-3" style={{ borderLeftColor: t.color, borderLeftWidth: 4 }}>
                <p className="font-medium">{t.name} <span className="text-xs font-normal text-muted-foreground">{t.code}</span></p>
                <p className="text-sm text-muted-foreground">Team Leader: {t.leader?.name ?? '–'}</p>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm tabular-nums">
                  <span className="inline-flex items-center gap-1"><Users className="size-3.5" /> {t.memberCount} members</span>
                  <span className="inline-flex items-center gap-1"><Wrench className="size-3.5" /> {t.equipmentCount} equipment</span>
                </div>
                <p className="mt-1 flex items-start gap-1 text-xs text-muted-foreground"><Truck className="mt-0.5 size-3.5 shrink-0" /> {t.vehicles.length ? t.vehicles.map((v) => `${v.name} (${v.plate})`).join(', ') : 'No vehicles'}</p>
              </div>
            ))}
          </div>
        )}
      </Section>

      <Section title="Employees">
        {users.loading && !users.data ? <Loading /> : users.error ? <ErrorNote message={users.error} onRetry={users.reload} /> : (
          <div className={TABLE_WRAP}>
            <table className="w-full min-w-[860px] text-sm">
              <thead className="bg-muted/50"><tr><th className={TH}>Name</th><th className={TH}>Email</th><th className={TH}>Role</th><th className={TH}>Team</th><th className={TH}>Language</th><th className={TH}>Location consent</th><th className={TH}>Active</th></tr></thead>
              <tbody>
                {(users.data ?? []).map((u) => (
                  <tr key={u.id} className={`border-t ${u.active ? '' : 'opacity-60'}`}>
                    <td className={`${TD} font-medium`}>{u.name}</td>
                    <td className={TD}>{u.email}</td>
                    <td className={TD}>{ROLE_LABEL[u.role]}</td>
                    <td className={TD}>{u.team ? <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full" style={{ background: u.team.color }} />{u.team.name}</span> : '–'}</td>
                    <td className={TD}>
                      <NativeSelect className="h-9 w-20" value={u.language} disabled={busy} aria-label={`Language of ${u.name}`} onChange={(e) => patch(u.id, { language: e.target.value as Lang })}>
                        <option value="EN">EN</option><option value="DE">DE</option><option value="RU">RU</option>
                      </NativeSelect>
                    </td>
                    <td className={TD}><Switch checked={u.locationConsent} disabled={busy} aria-label={`Location consent of ${u.name}`} onCheckedChange={(v) => patch(u.id, { locationConsent: v })} /></td>
                    <td className={TD}><Switch checked={u.active} disabled={busy} aria-label={`${u.name} active`} onCheckedChange={(v) => patch(u.id, { active: v })} /></td>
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
