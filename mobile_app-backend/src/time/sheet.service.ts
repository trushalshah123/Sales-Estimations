import { BadRequestException, Injectable } from '@nestjs/common';
import { z } from 'zod';
import { teamIdOf, type AuthUser } from '../core/auth.js';
import { PrismaService } from '../core/prisma.service.js';
import { AuditService } from '../core/services.js';
import { addDays, dayRange, mondayOf, toDateOnly, ymd, minutesBetween } from '../core/util.js';

export const weekApproveSchema = z.object({
  weekStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  userIds: z.array(z.string().min(1)).min(1),
});

@Injectable()
export class SheetService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private weekRange(weekStart?: string) {
    if (weekStart && !/^\d{4}-\d{2}-\d{2}$/.test(weekStart)) throw new BadRequestException('weekStart must be YYYY-MM-DD');
    const monday = mondayOf(weekStart ? toDateOnly(weekStart) : undefined);
    return { monday, gte: dayRange(monday).gte, lt: dayRange(addDays(monday, 6)).lt };
  }

  async week(user: AuthUser, q: { weekStart?: string; teamId?: string }) {
    const { monday, gte, lt } = this.weekRange(q.weekStart);
    const teamId = user.role === 'TEAM_LEADER' ? teamIdOf(user) : q.teamId || undefined;
    const users = await this.prisma.user.findMany({
      where: { active: true, role: { in: ['FIELD_EMPLOYEE', 'TEAM_LEADER'] }, ...(teamId ? { teamId } : {}) },
      select: { id: true, name: true, weeklyHours: true, team: { select: { id: true, name: true, code: true, color: true } } },
      orderBy: [{ team: { code: 'asc' } }, { name: 'asc' }],
    });
    const entries = await this.prisma.timeEntry.findMany({
      where: { userId: { in: users.map((u) => u.id) }, start: { gte, lt } },
      select: { userId: true, start: true, end: true, productive: true, status: true, type: true },
    });
    const now = new Date();
    return users.map((u) => {
      const mine = entries.filter((e) => e.userId === u.id);
      const days = Array.from({ length: 7 }, (_, i) => {
        const date = ymd(addDays(monday, i));
        let minutes = 0;
        let productiveMinutes = 0;
        for (const e of mine) {
          if (ymd(toDateOnly(e.start)) !== date) continue;
          const m = minutesBetween(e.start, e.end ?? now);
          if (e.type !== 'BREAK') minutes += m;
          if (e.productive) productiveMinutes += m;
        }
        return { date, minutes, productiveMinutes };
      });
      return {
        user: { id: u.id, name: u.name, team: u.team ? { id: u.team.id, name: u.team.name, code: u.team.code, color: u.team.color } : null },
        days,
        totalMinutes: days.reduce((s, d) => s + d.minutes, 0),
        targetMinutes: u.weeklyHours * 60,
        approved: mine.length > 0 && mine.every((e) => e.status === 'APPROVED'),
      };
    });
  }

  async approve(user: AuthUser, body: z.infer<typeof weekApproveSchema>) {
    const { gte, lt } = this.weekRange(body.weekStart);
    let count = 0;
    for (const userId of new Set(body.userIds)) {
      const target = await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
      if (!target) continue;
      const res = await this.prisma.timeEntry.updateMany({
        where: { userId, start: { gte, lt }, status: { not: 'CORRECTION_PENDING' }, end: { not: null } },
        data: { status: 'APPROVED' },
      });
      await this.audit.log({
        entity: 'TimeSheet',
        entityId: userId,
        action: 'WEEK_APPROVED',
        before: null,
        after: { weekStart: body.weekStart, entriesApproved: res.count },
        actorId: user.id,
      });
      count += 1;
    }
    return { count };
  }
}
