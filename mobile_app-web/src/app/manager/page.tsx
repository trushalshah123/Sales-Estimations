'use client';

import Link from 'next/link';
import { useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronRight, Users } from 'lucide-react';
import { ErrorNote, Loading, PageHeader, Pill, toneOf, EmptyState } from '@/components/shared';
import { HoursBar, Section } from '@/components/manager/common';
import { useApi } from '@/lib/hooks';
import { fmtAgo, fmtHours, fmtTime, TASK_TYPE_LABEL, TIME_TYPE_LABEL, ISSUE_TYPE_LABEL } from '@/lib/format';
import type { IssueDto, PlannedVsActual, TaskDto, TeamToday } from '@/lib/types';

const OVERRUN_LABEL = { OK: 'On track', LIKELY: 'Likely to be exceeded', EXCEEDED: 'Exceeded' } as const;

function ProjectRow({ p }: { p: PlannedVsActual }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="py-3">
      <button className="flex w-full items-start gap-2 text-left" onClick={() => setOpen(!open)} aria-expanded={open}>
        {open ? <ChevronDown className="mt-1 size-4 shrink-0" /> : <ChevronRight className="mt-1 size-4 shrink-0" />}
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate font-medium">{p.project.name}</p>
              <p className="text-xs text-muted-foreground">{p.project.erpNumber} · {p.project.customerName}</p>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-lg font-semibold tabular-nums">{Math.round(p.percent)}%</span>
              <Pill tone={toneOf(p.status)}>{OVERRUN_LABEL[p.status]}</Pill>
            </div>
          </div>
          <HoursBar planned={p.plannedHours} actual={p.actualHours} forecast={p.forecastHours} status={p.status} />
          <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-xs tabular-nums text-muted-foreground">
            <span>Planned <b className="text-foreground">{fmtHours(p.plannedHours)}</b></span>
            <span>Actual <b className="text-foreground">{fmtHours(p.actualHours)}</b></span>
            <span>Forecast <b className={p.status === 'OK' ? 'text-foreground' : 'text-warning'}>{fmtHours(p.forecastHours)}</b></span>
          </div>
        </div>
      </button>
      {open && (
        <ul className="mt-3 ml-6 space-y-2 border-l-2 border-moss/30 pl-3">
          {p.positions.map((s) => {
            const st = s.actualHours >= s.plannedHours ? 'EXCEEDED' : s.actualHours >= s.plannedHours * 0.9 ? 'LIKELY' : 'OK';
            return (
              <li key={s.posNo} className="space-y-1">
                <div className="flex justify-between gap-2 text-xs">
                  <span className="truncate"><b>{s.posNo}</b> {s.title}</span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">{fmtHours(s.actualHours)} / {fmtHours(s.plannedHours)}</span>
                </div>
                <HoursBar planned={s.plannedHours} actual={s.actualHours} status={st} slim />
              </li>
            );
          })}
          {!p.positions.length && <li className="text-xs text-muted-foreground">No service positions.</li>}
          <li><Link href="/manager/projects" className="text-xs text-moss underline">All projects</Link></li>
        </ul>
      )}
    </li>
  );
}

function TeamCard({ t }: { t: TeamToday }) {
  return (
    <div className="rounded-lg border p-3" style={{ borderTopColor: t.team.color, borderTopWidth: 3 }}>
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="font-medium">{t.team.name}</p>
          <p className="text-xs text-muted-foreground">Team Leader: {t.leader?.name ?? '–'}</p>
        </div>
        <Pill tone={t.checklistStatus === 'CONFIRMED' ? 'green' : t.checklistStatus === 'OPEN' ? 'orange' : 'neutral'}>
          Checklist {t.checklistStatus === 'NONE' ? 'n/a' : t.checklistStatus === 'OPEN' ? 'open' : 'confirmed'}
        </Pill>
      </div>
      {t.missingItems > 0 && <p className="mt-2 text-sm font-medium text-warning">{t.missingItems} missing item{t.missingItems > 1 ? 's' : ''} on loading checklist</p>}
      <ul className="mt-2 space-y-1 text-sm">
        {t.members.map((m) => (
          <li key={m.id} className="flex items-center justify-between gap-2">
            <span className="truncate">{m.name}</span>
            {m.activeType ? (
              <span className="shrink-0 text-xs text-muted-foreground">{TIME_TYPE_LABEL[m.activeType]}{m.since ? ` since ${fmtTime(m.since)}` : ''}</span>
            ) : (
              <span className="shrink-0 text-xs text-muted-foreground">Not clocked in</span>
            )}
          </li>
        ))}
      </ul>
      <div className="mt-2 border-t pt-2 text-xs text-muted-foreground">
        {t.jobs.length ? t.jobs.map((j) => <p key={j.id}>{j.startTime} · {j.projectName}</p>) : 'No jobs today'}
      </div>
    </div>
  );
}

export default function ManagerDashboard() {
  const pva = useApi<PlannedVsActual[]>('/dashboard/planned-vs-actual');
  const teams = useApi<TeamToday[]>('/dashboard/teams-today');
  const tasks = useApi<TaskDto[]>('/tasks?status=OPEN');
  const issues = useApi<IssueDto[]>('/issues?status=OPEN');

  const alerts = (pva.data ?? []).filter((p) => p.status !== 'OK');
  const myTasks = (tasks.data ?? []).filter((t) => t.assigneeRole === 'OPERATIONAL_MANAGER');

  return (
    <div className="space-y-4">
      <PageHeader title="Operations dashboard" subtitle="Planned-versus-actual hours, teams today and open items" />

      {alerts.length > 0 && (
        <div className="rounded-xl border border-warning/40 bg-[#fdecd9] p-4">
          <p className="flex items-center gap-2 font-semibold text-[#9a4a0b]"><AlertTriangle className="size-4" /> Planned working hours likely to be exceeded</p>
          <ul className="mt-2 space-y-1 text-sm text-[#7a3a08]">
            {alerts.map((p) => (
              <li key={p.project.id} className="flex flex-wrap items-center justify-between gap-2">
                <Link href={`/manager/projects/${p.project.id}`} className="font-medium underline">{p.project.name}</Link>
                <span className="tabular-nums">{Math.round(p.percent)}% · forecast {fmtHours(p.forecastHours)} of {fmtHours(p.plannedHours)} · {OVERRUN_LABEL[p.status]}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <Section title="Planned versus actual hours" subtitle="Bar = actual (solid) and forecast (light). Markers at 90% (orange) and 100% (dark) of planned hours.">
        {pva.loading && !pva.data ? <Loading /> : pva.error ? <ErrorNote message={pva.error} onRetry={pva.reload} /> : (
          <ul className="divide-y">{(pva.data ?? []).map((p) => <ProjectRow key={p.project.id} p={p} />)}</ul>
        )}
      </Section>

      <Section title="Teams today" actions={<Users className="size-4 text-muted-foreground" />}>
        {teams.loading && !teams.data ? <Loading /> : teams.error ? <ErrorNote message={teams.error} onRetry={teams.reload} /> : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{(teams.data ?? []).map((t) => <TeamCard key={t.team.id} t={t} />)}</div>
        )}
      </Section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Open tasks for the Operational Manager">
          {tasks.error ? <ErrorNote message={tasks.error} onRetry={tasks.reload} /> : !myTasks.length ? <EmptyState title="No open tasks" /> : (
            <ul className="divide-y">
              {myTasks.map((t) => (
                <li key={t.id} className="py-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-medium">{t.title}</p>
                    <Pill tone={t.type === 'OVERRUN' ? 'orange' : 'neutral'}>{TASK_TYPE_LABEL[t.type]}</Pill>
                  </div>
                  <p className="text-sm text-muted-foreground">{t.description}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {t.project ? <Link className="text-moss underline" href={`/manager/projects/${t.project.id}`}>{t.project.name}</Link> : 'No project'} · {fmtAgo(t.createdAt)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Section>
        <Section title="Open issues">
          {issues.error ? <ErrorNote message={issues.error} onRetry={issues.reload} /> : !(issues.data ?? []).length ? <EmptyState title="No open issues" /> : (
            <ul className="divide-y">
              {(issues.data ?? []).map((i) => (
                <li key={i.id} className="py-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <Link className="font-medium underline" href={`/manager/projects/${i.project.id}`}>{i.project.name}</Link>
                    <Pill tone="red">{ISSUE_TYPE_LABEL[i.type]}</Pill>
                  </div>
                  <p className="text-sm text-muted-foreground">{i.description}</p>
                  <p className="text-xs text-muted-foreground">{i.reportedBy.name} · {fmtAgo(i.createdAt)}</p>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </div>
  );
}
