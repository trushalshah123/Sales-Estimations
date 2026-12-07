import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { z } from 'zod';
import type { Prisma } from '../generated/prisma/client.js';
import { JobStatus } from '../generated/prisma/enums.js';
import { assertTeamAccess, isField, teamIdOf, type AuthUser } from '../core/auth.js';
import { PrismaService } from '../core/prisma.service.js';
import { AuditService, HoursService } from '../core/services.js';
import { num, today, toDateOnly, ymd } from '../core/util.js';
import { attachmentDto, customerDto, navigationUrl, teamRef } from './mappers.js';

export const jobStatusSchema = z.object({ status: z.enum([JobStatus.IN_PROGRESS, JobStatus.DONE]) });
const dateParam = z.string().regex(/^\d{4}-\d{2}-\d{2}/);

const jobInclude = {
  team: true,
  project: { include: { customer: true } },
  positions: { include: { servicePosition: true }, orderBy: { servicePosition: { posNo: 'asc' } } },
  reports: { select: { id: true, status: true }, orderBy: { createdAt: 'asc' } },
} satisfies Prisma.JobInclude;
type JobRow = Prisma.JobGetPayload<{ include: typeof jobInclude }>;

@Injectable()
export class JobsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly hours: HoursService,
    private readonly audit: AuditService,
  ) {}

  summary(j: JobRow) {
    const report = j.reports[0];
    return {
      id: j.id,
      date: ymd(j.date),
      startTime: j.startTime,
      plannedHours: num(j.plannedHours),
      status: j.status,
      changedAt: j.changedAt ? j.changedAt.toISOString() : null,
      changeNote: j.changeNote,
      team: teamRef(j.team),
      project: {
        id: j.project.id,
        name: j.project.name,
        erpNumber: j.project.erpNumber,
        address: j.project.address,
        city: j.project.city,
        lat: j.project.lat,
        lng: j.project.lng,
      },
      customer: { name: j.project.customer.name },
      positions: j.positions.map((p) => ({
        servicePositionId: p.servicePositionId,
        posNo: p.servicePosition.posNo,
        title: p.servicePosition.title,
        unit: p.servicePosition.unit,
        plannedQty: num(p.plannedQty),
        plannedHours: num(p.plannedHours),
      })),
      reportId: report?.id ?? null,
      reportStatus: report?.status ?? null,
    };
  }

  async list(user: AuthUser, q: { from?: string; to?: string; teamId?: string }) {
    const where: Prisma.JobWhereInput = {};
    const range: Prisma.DateTimeFilter = {};
    if (q.from) range.gte = toDateOnly(this.parseDate(q.from));
    if (q.to) range.lte = toDateOnly(this.parseDate(q.to));
    if (q.from || q.to) where.date = range;
    if (isField(user)) where.teamId = teamIdOf(user)!;
    else if (q.teamId) where.teamId = q.teamId;
    const rows = await this.prisma.job.findMany({
      where,
      include: jobInclude,
      orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
    });
    return rows.map((j) => this.summary(j));
  }

  private parseDate(s: string) {
    if (!dateParam.safeParse(s).success) throw new BadRequestException('Dates must be in the format YYYY-MM-DD');
    return s.slice(0, 10);
  }

  async todayJobs(user: AuthUser) {
    const d = today();
    return this.list(user, { from: ymd(d), to: ymd(d) });
  }

  async detail(user: AuthUser, id: string) {
    const j = await this.prisma.job.findUnique({
      where: { id },
      include: {
        ...jobInclude,
        additionalWork: { select: { id: true, number: true, status: true, category: true } },
        attachments: true,
        project: { include: { customer: true, attachments: true } },
      },
    });
    if (!j) throw new NotFoundException('Job not found');
    assertTeamAccess(user, j.teamId);
    const h = await this.hours.projectHours(j.projectId);
    const attachments = [...j.project.attachments, ...j.attachments]
      .filter((a) => !a.workReportId && !a.additionalWorkId)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    return {
      ...this.summary(j),
      customerRequirements: j.customerRequirements,
      specialInstructions: j.specialInstructions,
      navigationUrl: navigationUrl(j.project.lat, j.project.lng),
      project: {
        id: j.project.id,
        name: j.project.name,
        erpNumber: j.project.erpNumber,
        address: j.project.address,
        city: j.project.city,
        lat: j.project.lat,
        lng: j.project.lng,
        description: j.project.description,
        status: j.project.status,
        plannedHours: h.plannedHours,
        actualHours: h.actualHours,
        overrun: h.status,
      },
      customer: customerDto(j.project.customer),
      attachments: attachments.map(attachmentDto),
      additionalWork: j.additionalWork.map((a) => ({ id: a.id, number: a.number, status: a.status, category: a.category })),
    };
  }

  async setStatus(user: AuthUser, id: string, status: 'IN_PROGRESS' | 'DONE') {
    const j = await this.prisma.job.findUnique({ where: { id } });
    if (!j) throw new NotFoundException('Job not found');
    if (!isField(user)) throw new ForbiddenException('Only field users can change the job status');
    assertTeamAccess(user, j.teamId);
    if (j.status === 'DONE' && status === 'IN_PROGRESS') throw new BadRequestException('This job is already done');
    if (j.status !== status) {
      await this.prisma.job.update({ where: { id }, data: { status } });
      await this.audit.log({
        actorId: user.id,
        entity: 'Job',
        entityId: id,
        action: 'STATUS_CHANGE',
        before: { status: j.status },
        after: { status },
      });
    }
    const row = await this.prisma.job.findUniqueOrThrow({ where: { id }, include: jobInclude });
    return this.summary(row);
  }

  async myResources(user: AuthUser) {
    const teamId = teamIdOf(user);
    if (!teamId) throw new ForbiddenException('Only field users have team resources');
    const [vehicles, equipment] = await Promise.all([
      this.prisma.vehicle.findMany({ where: { teamId }, orderBy: { name: 'asc' } }),
      this.prisma.equipment.findMany({ where: { teamId }, orderBy: { name: 'asc' } }),
    ]);
    return {
      vehicles: vehicles.map((v) => ({ id: v.id, plate: v.plate, name: v.name, type: v.type })),
      equipment: equipment.map((e) => ({ id: e.id, name: e.name, kind: e.kind, status: e.status, serial: e.serial })),
    };
  }
}
