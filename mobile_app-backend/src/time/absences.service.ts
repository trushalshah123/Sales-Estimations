import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { z } from 'zod';
import { isField, teamIdOf, type AuthUser } from '../core/auth.js';
import { PrismaService } from '../core/prisma.service.js';
import { Notifier } from '../core/services.js';
import { toDateOnly, ymd } from '../core/util.js';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
export const absenceSchema = z.object({ type: z.enum(['VACATION', 'SICK', 'OTHER']), from: day, to: day, note: z.string().max(500).optional() });
export const absenceDecisionSchema = z.object({ approve: z.boolean() });

const include = {
  user: { select: { id: true, name: true, team: { select: { id: true, name: true, code: true, color: true } } } },
  decidedBy: { select: { id: true, name: true } },
} as const;

type Row = Awaited<ReturnType<AbsencesService['findRows']>>[number];

const toDto = (a: Row) => ({
  id: a.id,
  type: a.type,
  from: ymd(a.from),
  to: ymd(a.to),
  note: a.note,
  status: a.status,
  createdAt: a.createdAt,
  user: {
    id: a.user.id,
    name: a.user.name,
    team: a.user.team ? { id: a.user.team.id, name: a.user.team.name, code: a.user.team.code, color: a.user.team.color } : null,
  },
  decidedBy: a.decidedBy ? { id: a.decidedBy.id, name: a.decidedBy.name } : null,
});

@Injectable()
export class AbsencesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifier: Notifier,
  ) {}

  findRows(where: Record<string, unknown>) {
    return this.prisma.absence.findMany({ where, orderBy: [{ from: 'desc' }, { createdAt: 'desc' }], take: 500, include });
  }

  async list(user: AuthUser, q: { status?: string; mine?: string }) {
    const where: Record<string, unknown> = {};
    if (q.status) {
      if (!['REQUESTED', 'APPROVED', 'REJECTED'].includes(q.status)) throw new BadRequestException('Unknown status');
      where.status = q.status;
    }
    if (isField(user) || q.mine === 'true') where.userId = user.id;
    return (await this.findRows(where)).map(toDto);
  }

  async create(user: AuthUser, body: z.infer<typeof absenceSchema>) {
    teamIdOf(user);
    if (body.to < body.from) throw new BadRequestException('The end date must not be before the start date');
    const created = await this.prisma.absence.create({
      data: { userId: user.id, type: body.type, from: toDateOnly(body.from), to: toDateOnly(body.to), note: body.note ?? null },
      include,
    });
    await this.notifier.notifyRole('OPERATIONAL_MANAGER', {
      kind: 'ABSENCE',
      title: 'Absence request',
      body: `${user.name} requested ${body.type.toLowerCase()} from ${body.from} to ${body.to}.`,
      link: '/manager/approvals',
    });
    return toDto(created);
  }

  async decide(user: AuthUser, id: string, body: z.infer<typeof absenceDecisionSchema>) {
    const absence = await this.prisma.absence.findUnique({ where: { id } });
    if (!absence) throw new NotFoundException('Absence request not found');
    if (absence.status !== 'REQUESTED') throw new BadRequestException('This request has already been decided');
    const updated = await this.prisma.absence.update({
      where: { id },
      data: { status: body.approve ? 'APPROVED' : 'REJECTED', decidedById: user.id },
      include,
    });
    await this.notifier.notify([absence.userId], {
      kind: 'ABSENCE',
      title: body.approve ? 'Absence approved' : 'Absence rejected',
      body: `Your absence request from ${ymd(absence.from)} to ${ymd(absence.to)} was ${body.approve ? 'approved' : 'rejected'}.`,
      link: '/app/time',
    });
    return toDto(updated);
  }
}
