import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { z } from 'zod';
import { isField, type AuthUser } from '../core/auth.js';
import { PrismaService } from '../core/prisma.service.js';
import { AuditService, Notifier } from '../core/services.js';
import { correctionIncludeArg, entryInclude, snapshot, TIME_TYPES, toCorrectionDto, toEntryDto } from './time.dto.js';
import { TimeService } from './time.service.js';

export const correctionSchema = z.object({
  newStart: z.coerce.date(),
  newEnd: z.coerce.date(),
  newType: z.enum(TIME_TYPES).optional(),
  reason: z.string().trim().min(3, 'Please give a reason').max(1000),
});
export const decisionSchema = z.object({ approve: z.boolean(), note: z.string().max(500).optional() });
export const officeEditSchema = z.object({
  start: z.coerce.date().optional(),
  end: z.coerce.date().optional(),
  type: z.enum(TIME_TYPES).optional(),
  reason: z.string().trim().min(3, 'Please give a reason').max(1000),
});

@Injectable()
export class CorrectionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly time: TimeService,
    private readonly audit: AuditService,
    private readonly notifier: Notifier,
  ) {}

  async request(user: AuthUser, entryId: string, body: z.infer<typeof correctionSchema>) {
    const entry = await this.time.loadScoped(user, entryId);
    if (body.newEnd <= body.newStart) throw new BadRequestException('The end must be after the start');
    if (entry.corrections.length) throw new BadRequestException('A correction is already pending for this entry');
    const created = await this.prisma.$transaction(async (tx) => {
      const c = await tx.timeCorrection.create({
        data: {
          timeEntryId: entry.id,
          requestedById: user.id,
          newStart: body.newStart,
          newEnd: body.newEnd,
          newType: body.newType ?? null,
          reason: body.reason,
        },
        include: correctionIncludeArg,
      });
      await tx.timeEntry.update({ where: { id: entry.id }, data: { status: 'CORRECTION_PENDING' } });
      return c;
    });
    await this.notifier.notifyRole('OFFICE_STAFF', {
      kind: 'TIME_CORRECTION',
      title: 'Time correction requested',
      body: `${user.name} requested a correction for a ${entry.type} entry.`,
      link: '/office/time',
    });
    return toCorrectionDto(created);
  }

  async list(user: AuthUser, status?: string) {
    const where: Record<string, unknown> = {};
    if (status) {
      if (!['REQUESTED', 'APPROVED', 'REJECTED'].includes(status)) throw new BadRequestException('Unknown status');
      where.status = status;
    }
    if (isField(user)) where.requestedById = user.id;
    const rows = await this.prisma.timeCorrection.findMany({ where, orderBy: { createdAt: 'desc' }, take: 500, include: correctionIncludeArg });
    return rows.map(toCorrectionDto);
  }

  async decide(user: AuthUser, id: string, body: z.infer<typeof decisionSchema>) {
    const corr = await this.prisma.timeCorrection.findUnique({ where: { id }, include: { timeEntry: true } });
    if (!corr) throw new NotFoundException('Correction not found');
    if (corr.status !== 'REQUESTED') throw new BadRequestException('This correction has already been decided');
    const entry = corr.timeEntry;
    const now = new Date();

    if (body.approve) {
      const type = corr.newType ?? entry.type;
      await this.audit.log({
        entity: 'TimeEntry',
        entityId: entry.id,
        action: 'CORRECTION_APPROVED',
        before: snapshot(entry),
        after: { ...snapshot({ start: corr.newStart, end: corr.newEnd, type }), reason: corr.reason, note: body.note ?? null },
        actorId: user.id,
      });
      await this.prisma.timeEntry.update({
        where: { id: entry.id },
        data: { start: corr.newStart, end: corr.newEnd, type, productive: type === 'WORK', source: 'CORRECTION', status: 'APPROVED' },
      });
    } else {
      await this.audit.log({
        entity: 'TimeEntry',
        entityId: entry.id,
        action: 'CORRECTION_REJECTED',
        before: snapshot(entry),
        after: { requested: snapshot({ start: corr.newStart, end: corr.newEnd, type: corr.newType ?? entry.type }), reason: corr.reason, note: body.note ?? null },
        actorId: user.id,
      });
      await this.prisma.timeEntry.update({ where: { id: entry.id }, data: { status: 'RECORDED' } });
    }
    const updated = await this.prisma.timeCorrection.update({
      where: { id },
      data: { status: body.approve ? 'APPROVED' : 'REJECTED', decidedById: user.id, decidedAt: now },
      include: correctionIncludeArg,
    });
    await this.notifier.notify([corr.requestedById], {
      kind: 'TIME_CORRECTION',
      title: body.approve ? 'Time correction approved' : 'Time correction rejected',
      body: body.note ? `Your correction request was ${body.approve ? 'approved' : 'rejected'}: ${body.note}` : `Your correction request was ${body.approve ? 'approved' : 'rejected'}.`,
      link: '/app/time',
    });
    return toCorrectionDto(updated);
  }

  async officeEdit(user: AuthUser, id: string, body: z.infer<typeof officeEditSchema>) {
    const entry = await this.prisma.timeEntry.findUnique({ where: { id } });
    if (!entry) throw new NotFoundException('Time entry not found');
    const start = body.start ?? entry.start;
    const end = body.end ?? entry.end;
    if (end && end <= start) throw new BadRequestException('The end must be after the start');
    const type = body.type ?? entry.type;
    await this.audit.log({
      entity: 'TimeEntry',
      entityId: id,
      action: 'OFFICE_EDIT',
      before: snapshot(entry),
      after: { ...snapshot({ start, end, type }), reason: body.reason },
      actorId: user.id,
      source: 'USER',
    });
    const updated = await this.prisma.timeEntry.update({
      where: { id },
      data: { start, end, type, productive: type === 'WORK', source: 'OFFICE', status: entry.status === 'CORRECTION_PENDING' ? entry.status : 'APPROVED' },
      include: entryInclude,
    });
    await this.notifier.notify([entry.userId], {
      kind: 'TIME_EDIT',
      title: 'Working time edited by the office',
      body: `Reason: ${body.reason}`,
      link: '/app/time',
    }, user.id);
    return toEntryDto(updated);
  }

  async audit_(user: AuthUser, id: string) {
    await this.time.loadScoped(user, id);
    const rows = await this.prisma.auditLog.findMany({
      where: { entity: 'TimeEntry', entityId: id },
      orderBy: { createdAt: 'desc' },
      include: { actor: { select: { id: true, name: true, role: true } } },
    });
    return rows.map((r) => ({
      id: r.id,
      entity: r.entity,
      entityId: r.entityId,
      action: r.action,
      before: r.before,
      after: r.after,
      source: r.source,
      createdAt: r.createdAt,
      actor: r.actor ? { id: r.actor.id, name: r.actor.name, role: r.actor.role } : null,
    }));
  }
}

