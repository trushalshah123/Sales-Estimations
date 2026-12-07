import { Injectable } from '@nestjs/common';
import { PrismaService } from '../core/prisma.service.js';
import { HoursService } from '../core/services.js';
import { num, round2, today } from '../core/util.js';

@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly hours: HoursService,
  ) {}

  async plannedVsActual() {
    const projects = await this.prisma.project.findMany({
      where: { status: 'ACTIVE' },
      include: { customer: { select: { name: true } }, positions: { orderBy: { posNo: 'asc' } } },
    });
    const hours = await this.hours.manyProjectHours(projects.map((p) => p.id));
    const rows = await Promise.all(
      projects.map(async (p) => {
        const h = hours.get(p.id)!;
        const byPos = await this.hours.actualHoursByPosition(p.id);
        return {
          project: { id: p.id, name: p.name, erpNumber: p.erpNumber, customerName: p.customer.name },
          plannedHours: h.plannedHours,
          actualHours: h.actualHours,
          scheduledRemainingHours: h.scheduledRemainingHours,
          forecastHours: h.forecastHours,
          percent: h.percent,
          status: h.status,
          positions: p.positions.map((s) => ({
            posNo: s.posNo,
            title: s.title,
            plannedHours: num(s.plannedHours),
            actualHours: round2(byPos.get(s.id) ?? 0),
          })),
        };
      }),
    );
    return rows.sort((a, b) => b.percent - a.percent);
  }

  async teamsToday() {
    const day = today();
    const [teams, running, jobs, checklists] = await Promise.all([
      this.prisma.team.findMany({
        orderBy: { code: 'asc' },
        include: {
          leader: { select: { id: true, name: true } },
          members: { where: { active: true }, select: { id: true, name: true }, orderBy: { name: 'asc' } },
        },
      }),
      this.prisma.timeEntry.findMany({ where: { end: null }, orderBy: { start: 'desc' }, select: { userId: true, type: true, start: true } }),
      this.prisma.job.findMany({
        where: { date: day },
        orderBy: { startTime: 'asc' },
        select: { id: true, teamId: true, startTime: true, status: true, project: { select: { name: true } } },
      }),
      this.prisma.checklist.findMany({
        where: { date: day },
        include: { entries: { where: { status: 'MISSING' }, select: { id: true } } },
      }),
    ]);
    const active = new Map<string, { type: string; start: Date }>();
    for (const r of running) if (!active.has(r.userId)) active.set(r.userId, { type: r.type, start: r.start });
    return teams.map((t) => {
      const cl = checklists.find((c) => c.teamId === t.id);
      return {
        team: { id: t.id, name: t.name, code: t.code, color: t.color },
        leader: t.leader ? { id: t.leader.id, name: t.leader.name } : null,
        members: t.members.map((m) => ({
          id: m.id,
          name: m.name,
          activeType: active.get(m.id)?.type ?? null,
          since: active.get(m.id)?.start.toISOString() ?? null,
        })),
        jobs: jobs
          .filter((j) => j.teamId === t.id)
          .map((j) => ({ id: j.id, projectName: j.project.name, startTime: j.startTime, status: j.status })),
        checklistStatus: cl ? cl.status : 'NONE',
        missingItems: cl ? cl.entries.length : 0,
      };
    });
  }
}
