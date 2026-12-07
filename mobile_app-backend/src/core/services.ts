import { Inject, Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import type { AuditSource, Role } from '../generated/prisma/enums.js';
import { PUSH_PROVIDER, type PushProvider } from './integrations/index.js';
import { PrismaService } from './prisma.service.js';
import { minutesBetween, num, round2, today, ymd } from './util.js';

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}
  async log(input: {
    actorId?: string | null;
    entity: string;
    entityId: string;
    action: string;
    before?: unknown;
    after?: unknown;
    source?: AuditSource;
  }) {
    const json = (v: unknown) => (v === undefined ? undefined : (JSON.parse(JSON.stringify(v)) as object));
    return this.prisma.auditLog.create({
      data: {
        actorId: input.actorId ?? null,
        entity: input.entity,
        entityId: input.entityId,
        action: input.action,
        before: json(input.before),
        after: json(input.after),
        source: input.source ?? 'USER',
      },
    });
  }
}

export type NotifyInput = { kind: string; title: string; body: string; link?: string; urgent?: boolean };

/** In-app notifications + (mock) push. */
@Injectable()
export class Notifier {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(PUSH_PROVIDER) private readonly push: PushProvider,
  ) {}

  async notify(userIds: string[], n: NotifyInput, exceptUserId?: string) {
    const ids = [...new Set(userIds)].filter((id) => id && id !== exceptUserId);
    if (!ids.length) return;
    await this.prisma.notification.createMany({
      data: ids.map((userId) => ({ userId, kind: n.kind, title: n.title, body: n.body, link: n.link, urgent: !!n.urgent })),
    });
    await Promise.all(ids.map((userId) => this.push.send({ userId, title: n.title, body: n.body, urgent: n.urgent })));
  }
  async notifyRole(role: Role | Role[], n: NotifyInput, exceptUserId?: string) {
    const roles = Array.isArray(role) ? role : [role];
    const users = await this.prisma.user.findMany({ where: { role: { in: roles }, active: true }, select: { id: true } });
    await this.notify(users.map((u) => u.id), n, exceptUserId);
  }
  async notifyTeam(teamId: string, n: NotifyInput, exceptUserId?: string) {
    const users = await this.prisma.user.findMany({ where: { teamId, active: true }, select: { id: true } });
    await this.notify(users.map((u) => u.id), n, exceptUserId);
  }
  async notifyTeamLeader(teamId: string, n: NotifyInput) {
    const team = await this.prisma.team.findUnique({ where: { id: teamId }, select: { leaderId: true } });
    if (team?.leaderId) await this.notify([team.leaderId], n);
  }
}

/** Human-readable running numbers: WR-2026-0001, MR-2026-0001, CO-2026-0001. */
@Injectable()
export class NumberService {
  constructor(private readonly prisma: PrismaService) {}
  async next(prefix: 'WR' | 'MR' | 'CO'): Promise<string> {
    const year = new Date().getFullYear();
    const key = `counter:${prefix}:${year}`;
    const current = await this.prisma.setting.findUnique({ where: { key } });
    let n = typeof current?.value === 'number' ? current.value : 0;
    if (!current) {
      // continue after seeded numbers
      const table = prefix === 'WR' ? this.prisma.workReport : prefix === 'MR' ? this.prisma.materialRequest : this.prisma.additionalWork;
      n = await (table as unknown as { count: () => Promise<number> }).count();
    }
    n += 1;
    await this.prisma.setting.upsert({ where: { key }, create: { key, value: n }, update: { value: n } });
    return `${prefix}-${year}-${String(n).padStart(4, '0')}`;
  }
}

export type Overrun = 'OK' | 'LIKELY' | 'EXCEEDED';
export type ProjectHours = {
  plannedHours: number;
  actualHours: number;
  scheduledRemainingHours: number;
  forecastHours: number;
  percent: number;
  status: Overrun;
};

/** Planned-versus-actual working time per project (person-hours). */
@Injectable()
export class HoursService {
  constructor(private readonly prisma: PrismaService) {}

  /** Actual hours = all time on the project except breaks (running entries count up to now). */
  async actualHoursByProject(projectIds?: string[]): Promise<Map<string, number>> {
    const entries = await this.prisma.timeEntry.findMany({
      where: { projectId: projectIds ? { in: projectIds } : { not: null }, type: { not: 'BREAK' } },
      select: { projectId: true, start: true, end: true },
    });
    const map = new Map<string, number>();
    for (const e of entries) map.set(e.projectId!, (map.get(e.projectId!) ?? 0) + minutesBetween(e.start, e.end) / 60);
    return map;
  }

  async actualHoursByPosition(projectId: string): Promise<Map<string, number>> {
    const entries = await this.prisma.timeEntry.findMany({
      where: { projectId, servicePositionId: { not: null }, type: 'WORK' },
      select: { servicePositionId: true, start: true, end: true },
    });
    const map = new Map<string, number>();
    for (const e of entries) map.set(e.servicePositionId!, (map.get(e.servicePositionId!) ?? 0) + minutesBetween(e.start, e.end) / 60);
    return map;
  }

  static classify(planned: number, forecast: number): Overrun {
    if (planned <= 0) return 'OK';
    const pct = (forecast / planned) * 100;
    return pct >= 100 ? 'EXCEEDED' : pct >= 90 ? 'LIKELY' : 'OK';
  }

  async projectHours(projectId: string): Promise<ProjectHours> {
    return (await this.manyProjectHours([projectId])).get(projectId)!;
  }

  async manyProjectHours(projectIds: string[]): Promise<Map<string, ProjectHours>> {
    const [projects, actual, remainingJobs] = await Promise.all([
      this.prisma.project.findMany({ where: { id: { in: projectIds } }, select: { id: true, plannedHours: true } }),
      this.actualHoursByProject(projectIds),
      this.prisma.job.findMany({
        where: { projectId: { in: projectIds }, status: 'SCHEDULED', date: { gte: today() } },
        select: { projectId: true, plannedHours: true },
      }),
    ]);
    const remaining = new Map<string, number>();
    for (const j of remainingJobs) remaining.set(j.projectId, (remaining.get(j.projectId) ?? 0) + num(j.plannedHours));
    const out = new Map<string, ProjectHours>();
    for (const p of projects) {
      const plannedHours = num(p.plannedHours);
      const actualHours = round2(actual.get(p.id) ?? 0);
      const scheduledRemainingHours = round2(remaining.get(p.id) ?? 0);
      const forecastHours = round2(actualHours + scheduledRemainingHours);
      out.set(p.id, {
        plannedHours,
        actualHours,
        scheduledRemainingHours,
        forecastHours,
        percent: plannedHours ? Math.round((forecastHours / plannedHours) * 100) : 0,
        status: HoursService.classify(plannedHours, forecastHours),
      });
    }
    return out;
  }
}

/**
 * Keeps seeded demo data "current": the seed stores the day it was created (setting `demoAnchor`);
 * on start-up and every hour, all date/time columns are shifted by the number of days since then.
 * Disabled with DEMO_CLOCK=false.
 */
const SHIFT_COLUMNS: Record<string, string[]> = {
  User: ['createdAt'],
  Project: ['startDate', 'endDate', 'acceptedAt'],
  Job: ['date', 'changedAt'],
  Attachment: ['createdAt'],
  Checklist: ['date', 'confirmedAt'],
  Task: ['createdAt'],
  TimeEntry: ['start', 'end'],
  TimeCorrection: ['newStart', 'newEnd', 'decidedAt', 'createdAt'],
  Absence: ['from', 'to', 'createdAt'],
  WorkReport: ['date', 'signedAt', 'submittedAt', 'approvedAt', 'erpTransferredAt', 'createdAt'],
  ProjectEquipmentRequirement: ['date'],
  MaterialRequest: ['createdAt'],
  DefectReport: ['createdAt'],
  AdditionalWork: ['customerDecisionAt', 'createdAt'],
  QualityCheck: ['createdAt'],
  ProjectIssue: ['createdAt'],
  MessageThread: ['createdAt'],
  Message: ['createdAt'],
  MessageRead: ['readAt'],
  Notification: ['readAt', 'createdAt'],
  AiInteraction: ['createdAt'],
  AuditLog: ['createdAt'],
  IntegrationLog: ['createdAt'],
};

@Injectable()
export class DemoClock implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger('DemoClock');
  private timer?: NodeJS.Timeout;
  constructor(private readonly prisma: PrismaService) {}

  async onApplicationBootstrap() {
    if (process.env.DEMO_CLOCK === 'false') return;
    await this.roll().catch((e) => this.logger.warn(`demo clock skipped: ${e.message}`));
    this.timer = setInterval(() => this.roll().catch(() => undefined), 60 * 60 * 1000);
  }
  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  async roll() {
    const anchor = await this.prisma.setting.findUnique({ where: { key: 'demoAnchor' } });
    if (!anchor || typeof anchor.value !== 'string') return;
    const from = new Date(`${anchor.value}T00:00:00.000Z`);
    const to = today();
    const days = Math.round((to.getTime() - from.getTime()) / 86400000);
    if (days <= 0) return;
    await this.prisma.$transaction(async (tx) => {
      for (const [table, cols] of Object.entries(SHIFT_COLUMNS)) {
        const set = cols.map((c) => `"${c}" = "${c}" + make_interval(days => ${days})`).join(', ');
        await tx.$executeRawUnsafe(`UPDATE "${table}" SET ${set}`);
      }
      await tx.setting.update({ where: { key: 'demoAnchor' }, data: { value: ymd(to) } });
    });
    this.logger.log(`shifted demo data by ${days} day(s) to ${ymd(to)}`);
  }
}

