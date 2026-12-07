'use client';

import { AlertTriangle, CheckCircle2, ChevronRight, ClipboardCheck, Clock, FileCheck2, Inbox, MessageSquare, Package, ListTodo } from 'lucide-react';
import Link from 'next/link';
import { ErrorNote, Loading, PageHeader, Pill, StatCard, EmptyState } from '@/components/shared';
import { Panel } from '@/components/office/common';
import { useApi } from '@/lib/hooks';
import { fmtAgo, TIME_TYPE_LABEL } from '@/lib/format';
import type { OfficeDashboard, TeamToday } from '@/lib/types';

const CHECKLIST_STATUS_FALLBACK = { NONE: 'none today', OPEN: 'open', CONFIRMED: 'confirmed' } as const;

function iconFor(link: string) {
  if (link.includes('work-reports')) return FileCheck2;
  if (link.includes('time')) return Clock;
  if (link.includes('requests')) return Package;
  if (link.includes('change-orders')) return ClipboardCheck;
  if (link.includes('messages')) return MessageSquare;
  return Inbox;
}

export default function OfficeInboxPage() {
  const dash = useApi<OfficeDashboard>('/dashboard/office');
  const teams = useApi<TeamToday[]>('/dashboard/teams-today');
  const c = dash.data?.counts;

  return (
    <div className="space-y-6">
      <PageHeader title="Inbox" subtitle="Everything from the field that needs Office Staff attention." />
      {dash.error && <ErrorNote message={dash.error} onRetry={dash.reload} />}
      {dash.loading && !dash.data && <Loading />}
      {c && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
          <StatCard label="Work reports to review" value={c.reportsSubmitted} tone={c.reportsSubmitted ? 'orange' : 'neutral'} icon={<FileCheck2 className="size-4" />} href="/office/work-reports" />
          <StatCard label="Time corrections" value={c.correctionsPending} tone={c.correctionsPending ? 'orange' : 'neutral'} icon={<Clock className="size-4" />} href="/office/time" />
          <StatCard label="Material requests" value={c.materialRequestsOpen} tone={c.materialRequestsOpen ? 'orange' : 'neutral'} icon={<Package className="size-4" />} href="/office/requests" />
          <StatCard label="Open tasks" value={c.tasksOpen} tone={c.tasksOpen ? 'moss' : 'neutral'} icon={<ListTodo className="size-4" />} href="/office/requests" />
          <StatCard label="Change orders" value={c.changeOrdersOpen} tone={c.changeOrdersOpen ? 'orange' : 'neutral'} icon={<ClipboardCheck className="size-4" />} href="/office/change-orders" />
          <StatCard label="Unread messages" value={c.unreadMessages} tone={c.unreadMessages ? 'blue' : 'neutral'} icon={<MessageSquare className="size-4" />} href="/office/messages" />
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-5">
        <Panel title="Latest" className="xl:col-span-3">
          {dash.data && dash.data.latest.length === 0 && (
            <div className="p-4">
              <EmptyState icon={<CheckCircle2 className="size-6" />} title="All caught up" hint="New work reports, requests and messages appear here." />
            </div>
          )}
          <ul className="divide-y">
            {dash.data?.latest.map((l, i) => {
              const Icon = iconFor(l.link);
              return (
                <li key={i}>
                  <Link href={l.link} className="flex items-center gap-3 px-4 py-3 hover:bg-muted/60">
                    <span className={`grid size-9 shrink-0 place-items-center rounded-lg ${l.urgent ? 'bg-warning/15 text-warning' : 'bg-accent text-accent-foreground'}`}>
                      <Icon className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="truncate font-medium">{l.title}</span>
                        {l.urgent && (
                          <Pill tone="orange">
                            <AlertTriangle className="size-3" /> Urgent
                          </Pill>
                        )}
                      </span>
                      <span className="block truncate text-sm text-muted-foreground">{l.subtitle}</span>
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground">{fmtAgo(l.createdAt)}</span>
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </Panel>

        <Panel title="Teams today" className="xl:col-span-2">
          {teams.loading && !teams.data && <Loading />}
          {teams.error && <div className="p-4"><ErrorNote message={teams.error} onRetry={teams.reload} /></div>}
          <div className="grid gap-3 p-3 sm:grid-cols-2 xl:grid-cols-1">
            {teams.data?.map((t) => {
              const working = t.members.filter((m) => m.activeType);
              const idle = t.members.length - working.length;
              return (
                <div key={t.team.id} className="rounded-lg border p-3" style={{ borderLeft: `4px solid ${t.team.color}` }}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">{t.team.name}</span>
                    <Pill tone={t.checklistStatus === 'CONFIRMED' ? 'green' : t.checklistStatus === 'OPEN' ? 'orange' : 'neutral'}>
                      Loading checklist: {CHECKLIST_STATUS_FALLBACK[t.checklistStatus]}
                    </Pill>
                  </div>
                  <div className="mt-1 text-sm text-muted-foreground">
                    <span className="tabular-nums">{working.length}</span> working · <span className="tabular-nums">{idle}</span> idle
                    {t.leader && <> · Team Leader {t.leader.name}</>}
                  </div>
                  {working.length > 0 && (
                    <div className="mt-1 truncate text-xs text-muted-foreground">
                      {working.map((m) => `${m.name} (${TIME_TYPE_LABEL[m.activeType!]})`).join(', ')}
                    </div>
                  )}
                  {t.jobs.length > 0 && <div className="mt-1 truncate text-xs">{t.jobs.map((j) => `${j.startTime} ${j.projectName}`).join(' · ')}</div>}
                  {t.missingItems > 0 && (
                    <div className="mt-1.5">
                      <Pill tone="orange">
                        <AlertTriangle className="size-3" /> {t.missingItems} missing {t.missingItems === 1 ? 'item' : 'items'}
                      </Pill>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </Panel>
      </div>
    </div>
  );
}
