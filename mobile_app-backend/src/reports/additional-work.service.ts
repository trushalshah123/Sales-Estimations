import { BadRequestException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { z } from 'zod';
import type { Prisma } from '../generated/prisma/client.js';
import { isField, type AuthUser } from '../core/auth.js';
import { ERP_GATEWAY, type ErpGateway } from '../core/integrations/index.js';
import { PrismaService } from '../core/prisma.service.js';
import { AuditService, Notifier, NumberService } from '../core/services.js';
import { ymd } from '../core/util.js';
import { attachmentDto, numOrNull, projectRef, ReportsAccess, refOf, signatureSchema } from './reports.shared.js';

const STATUSES = ['REPORTED', 'REQUEST_PREPARED', 'SENT_TO_CUSTOMER', 'CUSTOMER_APPROVED', 'REJECTED'] as const;
const CATEGORIES = ['EXCAVATION', 'SOIL_CONDITIONS', 'MATERIAL', 'HOURS', 'CUSTOMER_CHANGE', 'CONSTRUCTION_SERVICE'] as const;

export const additionalWorkQuerySchema = z.object({ status: z.enum(STATUSES).optional(), projectId: z.string().optional() });
export const createAdditionalWorkSchema = z.object({
  projectId: z.string().min(1),
  jobId: z.string().min(1).optional(),
  category: z.enum(CATEGORIES),
  description: z.string().trim().min(1, 'Please describe the additional work').max(3000),
  measurements: z.string().max(1000).optional(),
  estimatedHours: z.number().min(0).max(1000).optional(),
  attachments: z.array(z.object({ url: z.string().min(1), name: z.string().min(1), mime: z.string().min(1) })).max(20).optional(),
});
export const prepareAdditionalWorkSchema = z.object({
  estimatedHours: z.number().min(0).max(1000),
  estimatedMaterial: z.string().max(1000).optional(),
  officeNote: z.string().max(2000).optional(),
});
export const customerDecisionSchema = z.object({
  approved: z.boolean(),
  customerName: z.string().trim().min(1, 'Customer name is required'),
  signatureDataUrl: signatureSchema.optional(),
});

const include = {
  project: { include: { customer: true } },
  job: true,
  reportedBy: true,
  attachments: { orderBy: { createdAt: 'asc' } },
} satisfies Prisma.AdditionalWorkInclude;
type Row = Prisma.AdditionalWorkGetPayload<{ include: typeof include }>;

@Injectable()
export class AdditionalWorkService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: ReportsAccess,
    private readonly audit: AuditService,
    private readonly notifier: Notifier,
    private readonly numbers: NumberService,
    @Inject(ERP_GATEWAY) private readonly erp: ErpGateway,
  ) {}

  private dto(r: Row) {
    return {
      id: r.id,
      number: r.number,
      category: r.category,
      description: r.description,
      measurements: r.measurements,
      estimatedHours: numOrNull(r.estimatedHours),
      estimatedMaterial: r.estimatedMaterial,
      status: r.status,
      officeNote: r.officeNote,
      erpQuoteRef: r.erpQuoteRef,
      customerApprovedBy: r.customerApprovedBy,
      customerDecisionAt: r.customerDecisionAt,
      hasSignature: !!r.customerSignature,
      createdAt: r.createdAt,
      project: { ...projectRef(r.project), customerName: r.project.customer.name },
      job: r.job ? { id: r.job.id, date: ymd(r.job.date) } : null,
      reportedBy: refOf(r.reportedBy),
      attachments: r.attachments.map(attachmentDto),
    };
  }

  private async load(id: string, user?: AuthUser): Promise<Row> {
    const r = await this.prisma.additionalWork.findUnique({ where: { id }, include });
    if (!r) throw new NotFoundException('Additional work not found');
    if (user && isField(user)) {
      const n = await this.prisma.job.count({ where: { projectId: r.projectId, teamId: user.teamId ?? '-' } });
      if (!n) throw new ForbiddenException('This additional work belongs to another team');
    }
    return r;
  }

  private async fresh(id: string) {
    return this.dto(await this.prisma.additionalWork.findUniqueOrThrow({ where: { id }, include }));
  }

  async list(user: AuthUser, q: z.infer<typeof additionalWorkQuerySchema>) {
    const where: Prisma.AdditionalWorkWhereInput = {
      ...(q.status ? { status: q.status } : {}),
      ...(q.projectId ? { projectId: q.projectId } : {}),
    };
    if (isField(user)) {
      if (!user.teamId) throw new ForbiddenException('You are not assigned to a team');
      where.project = { jobs: { some: { teamId: user.teamId } } };
    }
    const rows = await this.prisma.additionalWork.findMany({ where, include, orderBy: { createdAt: 'desc' } });
    return rows.map((r) => this.dto(r));
  }

  async get(id: string, user: AuthUser) {
    return this.dto(await this.load(id, user));
  }

  async create(user: AuthUser, body: z.infer<typeof createAdditionalWorkSchema>) {
    const project = await this.access.assertProjectAccess(user, body.projectId);
    if (body.jobId) {
      const job = await this.prisma.job.findUnique({ where: { id: body.jobId } });
      if (!job || job.projectId !== project.id) throw new BadRequestException('The job does not belong to this project');
      if (isField(user) && job.teamId !== user.teamId) throw new ForbiddenException('This job belongs to another team');
    }
    const number = await this.numbers.next('CO');
    const created = await this.prisma.additionalWork.create({
      data: {
        number,
        projectId: project.id,
        jobId: body.jobId,
        reportedById: user.id,
        category: body.category,
        description: body.description,
        measurements: body.measurements,
        estimatedHours: body.estimatedHours,
        status: 'REPORTED',
        attachments: {
          create: (body.attachments ?? []).map((a) => ({
            ...a,
            kind: 'ADDITIONAL_WORK_PHOTO' as const,
            projectId: project.id,
            jobId: body.jobId,
            uploadedById: user.id,
          })),
        },
      },
    });
    await this.audit.log({ actorId: user.id, entity: 'AdditionalWork', entityId: created.id, action: 'REPORTED', after: { number, category: body.category } });
    await this.notifier.notifyRole('OFFICE_STAFF', {
      kind: 'ADDITIONAL_WORK',
      title: `Additional work reported ${number}`,
      body: `${project.name}: ${body.description.slice(0, 120)}`,
      link: '/office/change-orders',
    });
    return this.fresh(created.id);
  }

  async prepare(id: string, user: AuthUser, body: z.infer<typeof prepareAdditionalWorkSchema>) {
    const r = await this.load(id);
    if (r.status !== 'REPORTED' && r.status !== 'REQUEST_PREPARED') {
      throw new BadRequestException(`Cannot prepare a change-order request in status ${r.status}`);
    }
    const res = await this.erp.createChangeOrderRequest({
      number: r.number,
      projectErpNumber: r.project.erpNumber,
      estimatedHours: body.estimatedHours,
      description: r.description,
    });
    await this.prisma.additionalWork.update({
      where: { id },
      data: {
        status: 'REQUEST_PREPARED',
        estimatedHours: body.estimatedHours,
        estimatedMaterial: body.estimatedMaterial,
        officeNote: body.officeNote,
        erpQuoteRef: res.erpRef,
      },
    });
    await this.audit.log({
      actorId: user.id,
      entity: 'AdditionalWork',
      entityId: id,
      action: 'REQUEST_PREPARED',
      before: { status: r.status, estimatedHours: numOrNull(r.estimatedHours) },
      after: { status: 'REQUEST_PREPARED', estimatedHours: body.estimatedHours, erpQuoteRef: res.erpRef },
    });
    await this.notifier.notify([r.reportedById], {
      kind: 'CHANGE_ORDER_PREPARED',
      title: `Change-order request ${r.number} prepared`,
      body: `${r.project.name}: quotation ${res.erpRef} created in GrünERP.`,
      link: '/app/requests',
    });
    return this.fresh(id);
  }

  async send(id: string, user: AuthUser) {
    const r = await this.load(id);
    if (r.status !== 'REQUEST_PREPARED') throw new BadRequestException('Prepare the change-order request before sending it to the customer');
    await this.prisma.additionalWork.update({ where: { id }, data: { status: 'SENT_TO_CUSTOMER' } });
    await this.prisma.integrationLog.create({
      data: {
        system: 'EMAIL',
        operation: 'sendChangeOrderRequest',
        reference: r.number,
        payload: { to: r.project.customer.email, simulated: true },
        status: 'OK',
      },
    });
    await this.audit.log({
      actorId: user.id,
      entity: 'AdditionalWork',
      entityId: id,
      action: 'SENT_TO_CUSTOMER',
      before: { status: r.status },
      after: { status: 'SENT_TO_CUSTOMER', system: 'EMAIL', simulated: true, to: r.project.customer.email },
    });
    return this.fresh(id);
  }

  async customerDecision(id: string, user: AuthUser, body: z.infer<typeof customerDecisionSchema>) {
    const r = await this.load(id, user);
    const open = r.status === 'REQUEST_PREPARED' || r.status === 'SENT_TO_CUSTOMER';
    if (body.approved) {
      if (!open) throw new BadRequestException('The change-order request must be prepared before the customer can approve it');
      if (!body.signatureDataUrl) throw new BadRequestException('The customer signature is required for an approval');
    } else if (!open && r.status !== 'REPORTED') {
      throw new BadRequestException(`A decision was already recorded (${r.status})`);
    }
    const now = new Date();
    const status = body.approved ? 'CUSTOMER_APPROVED' : 'REJECTED';
    await this.prisma.additionalWork.update({
      where: { id },
      data: {
        status,
        customerApprovedBy: body.approved ? body.customerName : null,
        customerSignature: body.approved ? body.signatureDataUrl : null,
        customerDecisionAt: now,
        ...(body.approved ? {} : { officeNote: `${r.officeNote ? r.officeNote + ' ' : ''}Rejected by ${body.customerName}.` }),
      },
    });
    await this.audit.log({
      actorId: user.id,
      entity: 'AdditionalWork',
      entityId: id,
      action: body.approved ? 'CUSTOMER_APPROVED' : 'CUSTOMER_REJECTED',
      before: { status: r.status },
      after: { status, customerName: body.customerName, decidedAt: now.toISOString(), signed: body.approved },
    });
    const n = {
      kind: 'CHANGE_ORDER_DECISION',
      title: `Additional work ${r.number}: ${body.approved ? 'customer approved' : 'rejected'}`,
      body: `${r.project.name}: ${body.customerName} ${body.approved ? 'approved' : 'rejected'} the change-order request.`,
    };
    const teamId = r.reportedBy.teamId;
    if (teamId) await this.notifier.notifyTeam(teamId, { ...n, link: '/app/requests' }, user.id);
    await this.notifier.notifyRole('OFFICE_STAFF', { ...n, link: '/office/change-orders' }, user.id);
    return this.fresh(id);
  }
}
