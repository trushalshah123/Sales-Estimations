import { randomUUID } from 'node:crypto';
import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { z } from 'zod';
import type { TimeType } from '../generated/prisma/enums.js';
import { isField, teamIdOf, type AuthUser } from '../core/auth.js';
import { PrismaService } from '../core/prisma.service.js';
import { HoursService, Notifier } from '../core/services.js';
import { addDays, dayRange, mondayOf, today, ymd } from '../core/util.js';
import { entryInclude, TIME_TYPES, toEntryDto, type EntryRow } from './time.dto.js';

export const clockInSchema = z.object({
  type: z.enum(TIME_TYPES),
  jobId: z.string().min(1).optional(),
  servicePositionId: z.string().min(1).optional(),
  note: z.string().max(500).optional(),
});
export const teamSwitchSchema = z.object({
  type: z.enum(TIME_TYPES),
  jobId: z.string().min(1).optional(),
  servicePositionId: z.string().min(1).optional(),
});

type Booking = { type: TimeType; jobId?: string; servicePositionId?: string; note?: string };

@Injectable()
export class TimeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly hours: HoursService,
    private readonly notifier: Notifier,
  ) {}

  // ───────────── helpers
  /** Loads an entry and checks the caller may see/touch it (own; team leader: team members; back office: all). */
  async loadScoped(user: AuthUser, id: string): Promise<EntryRow> {
    const entry = await this.prisma.timeEntry.findUnique({ where: { id }, include: entryInclude });
    if (!entry) throw new NotFoundException('Time entry not found');
    if (isField(user) && entry.userId !== user.id) {
      if (user.role !== 'TEAM_LEADER') throw new ForbiddenException('You can only access your own time entries');
      const owner = await this.prisma.user.findUnique({ where: { id: entry.userId }, select: { teamId: true } });
      if (!user.teamId || owner?.teamId !== user.teamId) throw new ForbiddenException('This belongs to another team');
    }
    return entry;
  }

  private async resolveBooking(user: AuthUser, b: Booking) {
    let projectId: string | null = null;
    if (b.jobId) {
      const job = await this.prisma.job.findUnique({ where: { id: b.jobId }, select: { projectId: true, teamId: true } });
      if (!job) throw new NotFoundException('Job not found');
      if (isField(user) && job.teamId !== user.teamId) throw new ForbiddenException('This job belongs to another team');
      projectId = job.projectId;
    }
    if (b.servicePositionId) {
      if (!projectId) throw new BadRequestException('A service position needs a job');
      const pos = await this.prisma.servicePosition.findUnique({ where: { id: b.servicePositionId }, select: { projectId: true } });
      if (!pos || pos.projectId !== projectId) throw new BadRequestException('Service position does not belong to the job\'s project');
    }
    return { projectId, jobId: b.jobId ?? null, servicePositionId: b.servicePositionId ?? null };
  }

  private async location(userId: string, projectId: string | null) {
    if (!projectId) return { lat: null, lng: null };
    const [user, setting, project] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: userId }, select: { locationConsent: true } }),
      this.prisma.setting.findUnique({ where: { key: 'org' } }),
      this.prisma.project.findUnique({ where: { id: projectId }, select: { lat: true, lng: true } }),
    ]);
    const tracking = (setting?.value as { locationTracking?: boolean } | null)?.locationTracking !== false;
    if (!user?.locationConsent || !tracking || !project) return { lat: null, lng: null };
    // deterministic mock GPS jitter around the site (about 10-30 m)
    const k = (userId.charCodeAt(userId.length - 1) % 10) + 1;
    return { lat: project.lat + k * 0.00002, lng: project.lng - k * 0.00002 };
  }

  /** Closes running entries of the given users (end = now). Returns affected project ids. */
  private async closeRunning(userIds: string[], now: Date): Promise<{ count: number; projectIds: string[] }> {
    const running = await this.prisma.timeEntry.findMany({
      where: { userId: { in: userIds }, end: null },
      select: { id: true, projectId: true },
    });
    if (!running.length) return { count: 0, projectIds: [] };
    await this.prisma.timeEntry.updateMany({ where: { id: { in: running.map((r) => r.id) } }, data: { end: now } });
    return { count: running.length, projectIds: [...new Set(running.map((r) => r.projectId).filter((p): p is string => !!p))] };
  }

  // ───────────── status / list
  async status(user: AuthUser) {
    const now = new Date();
    const todayRange = dayRange(today());
    const weekGte = dayRange(mondayOf()).gte;
    const weekLt = dayRange(addDays(mondayOf(), 6)).lt;
    const [active, weekEntries, me, teamRunning] = await Promise.all([
      this.prisma.timeEntry.findFirst({ where: { userId: user.id, end: null }, orderBy: { start: 'desc' }, include: entryInclude }),
      this.prisma.timeEntry.findMany({
        where: { userId: user.id, start: { gte: weekGte, lt: weekLt }, type: { not: 'BREAK' } },
        select: { start: true, end: true },
      }),
      this.prisma.user.findUnique({ where: { id: user.id }, select: { weeklyHours: true } }),
      user.teamId
        ? this.prisma.timeEntry.count({ where: { end: null, source: 'TEAM', user: { teamId: user.teamId, active: true } } })
        : Promise.resolve(0),
    ]);
    let todayMinutes = 0;
    let weekMinutes = 0;
    for (const e of weekEntries) {
      const m = Math.max(0, Math.round(((e.end ?? now).getTime() - e.start.getTime()) / 60000));
      weekMinutes += m;
      if (e.start >= todayRange.gte && e.start < todayRange.lt) todayMinutes += m;
    }
    return {
      active: active ? toEntryDto(active) : null,
      todayMinutes,
      weekMinutes,
      weekTargetMinutes: (me?.weeklyHours ?? 40) * 60,
      teamActive: teamRunning > 0,
    };
  }

  async list(user: AuthUser, q: { from?: string; to?: string; userId?: string }) {
    const where: Record<string, unknown> = {};
    if (isField(user)) {
      if (q.userId && q.userId !== user.id) {
        if (user.role !== 'TEAM_LEADER') throw new ForbiddenException('You can only see your own time entries');
        const member = await this.prisma.user.findUnique({ where: { id: q.userId }, select: { teamId: true } });
        if (!member || member.teamId !== user.teamId) throw new ForbiddenException('This person is not in your team');
        where.userId = q.userId;
      } else where.userId = user.id;
    } else if (q.userId) where.userId = q.userId;

    const start: { gte?: Date; lt?: Date } = {};
    if (q.from) start.gte = this.parseDay(q.from).gte;
    if (q.to) start.lt = this.parseDay(q.to).lt;
    if (start.gte || start.lt) where.start = start;

    const rows = await this.prisma.timeEntry.findMany({ where, orderBy: { start: 'desc' }, take: 1000, include: entryInclude });
    return rows.map(toEntryDto);
  }

  private parseDay(s: string) {
    if (!/^\d{4}-\d{2}-\d{2}/.test(s)) throw new BadRequestException('Dates must be YYYY-MM-DD');
    return dayRange(s);
  }

  // ───────────── clock
  async clockIn(user: AuthUser, body: z.infer<typeof clockInSchema>) {
    teamIdOf(user);
    const booking = await this.resolveBooking(user, body);
    const now = new Date();
    const closed = await this.closeRunning([user.id], now);
    const loc = await this.location(user.id, booking.projectId);
    const created = await this.prisma.timeEntry.create({
      data: {
        userId: user.id,
        ...booking,
        type: body.type,
        productive: body.type === 'WORK',
        start: now,
        source: 'APP',
        status: 'RECORDED',
        note: body.note ?? null,
        ...loc,
      },
      include: entryInclude,
    });
    await this.checkOverrun(closed.projectIds);
    return toEntryDto(created);
  }

  async clockOut(user: AuthUser) {
    const running = await this.prisma.timeEntry.findFirst({ where: { userId: user.id, end: null }, orderBy: { start: 'desc' } });
    if (!running) return null;
    const closed = await this.closeRunning([user.id], new Date());
    const updated = await this.prisma.timeEntry.findUnique({ where: { id: running.id }, include: entryInclude });
    await this.checkOverrun(closed.projectIds);
    return updated ? toEntryDto(updated) : null;
  }

  // ───────────── team time
  private async teamMembers(leader: AuthUser) {
    const teamId = teamIdOf(leader)!;
    const members = await this.prisma.user.findMany({
      where: { teamId, active: true, role: { in: ['FIELD_EMPLOYEE', 'TEAM_LEADER'] } },
      select: { id: true, locationConsent: true },
    });
    return { teamId, members };
  }

  async teamSwitch(user: AuthUser, body: z.infer<typeof teamSwitchSchema>) {
    const { members } = await this.teamMembers(user);
    const booking = await this.resolveBooking(user, body);
    const day = today();
    const absent = await this.prisma.absence.findMany({
      where: { userId: { in: members.map((m) => m.id) }, status: 'APPROVED', from: { lte: day }, to: { gte: day } },
      select: { userId: true },
    });
    const absentIds = new Set(absent.map((a) => a.userId));
    const present = members.filter((m) => !absentIds.has(m.id));
    const now = new Date();
    const teamBookingId = randomUUID();
    const closed = await this.closeRunning(present.map((m) => m.id), now);

    const ids: string[] = [];
    for (const m of present) {
      const loc = await this.location(m.id, booking.projectId);
      const e = await this.prisma.timeEntry.create({
        data: {
          userId: m.id,
          ...booking,
          type: body.type,
          productive: body.type === 'WORK',
          start: now,
          source: 'TEAM',
          status: 'RECORDED',
          teamBookingId,
          ...loc,
        },
        select: { id: true },
      });
      ids.push(e.id);
    }
    const rows = await this.prisma.timeEntry.findMany({ where: { id: { in: ids } }, include: entryInclude, orderBy: { user: { name: 'asc' } } });
    await this.checkOverrun(closed.projectIds);
    return { teamBookingId, entries: rows.map(toEntryDto) };
  }

  async teamStop(user: AuthUser) {
    const { members } = await this.teamMembers(user);
    const closed = await this.closeRunning(members.map((m) => m.id), new Date());
    await this.checkOverrun(closed.projectIds);
    return { count: closed.count };
  }

  // ───────────── overrun alert
  async checkOverrun(projectIds: string[]) {
    if (!projectIds.length) return;
    const hours = await this.hours.manyProjectHours(projectIds);
    const day = dayRange(today());
    for (const id of projectIds) {
      const h = hours.get(id);
      if (!h || h.status === 'OK') continue;
      const exists = await this.prisma.task.findFirst({
        where: { type: 'OVERRUN', projectId: id, createdAt: { gte: day.gte, lt: day.lt } },
        select: { id: true },
      });
      if (exists) continue;
      const project = await this.prisma.project.findUnique({ where: { id }, select: { name: true } });
      if (!project) continue;
      const title = `Planned working hours likely to be exceeded: ${project.name}`;
      await this.prisma.task.create({
        data: {
          type: 'OVERRUN',
          title,
          description: `Forecast ${h.forecastHours} h against ${h.plannedHours} h planned working hours (${h.percent}%) as of ${ymd(today())}.`,
          projectId: id,
          assigneeRole: 'OPERATIONAL_MANAGER',
        },
      });
      await this.notifier.notifyRole('OPERATIONAL_MANAGER', { kind: 'OVERRUN', title, body: `Forecast ${h.percent}% of planned working hours.`, link: '/manager' });
    }
  }
}

