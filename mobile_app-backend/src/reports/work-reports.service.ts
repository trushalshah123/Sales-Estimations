import { BadRequestException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { z } from 'zod';
import type { Prisma } from '../generated/prisma/client.js';
import { isField, teamIdOf, type AuthUser } from '../core/auth.js';
import { AI_PROVIDER, SPEECH_TO_TEXT, ERP_GATEWAY } from '../core/integrations/index.js';
import type { AiProvider, ErpGateway, SpeechToText } from '../core/integrations/index.js';
import { PrismaService } from '../core/prisma.service.js';
import { AuditService, Notifier, NumberService } from '../core/services.js';
import { minutesBetween, num, round2, ymd } from '../core/util.js';
import { ReportPdfService } from './report-pdf.service.js';
import { attachmentDto, numOrNull, projectRef, refOf, signatureSchema, teamRef } from './reports.shared.js';

const optText = z.string().max(5000).nullable().optional();
const lineSchema = z.object({
  servicePositionId: z.string().min(1),
  quantity: z.number().min(0),
  hours: z.number().min(0),
});

export const createReportSchema = z.object({ jobId: z.string().min(1) });
export const patchReportSchema = z.object({
  comments: optText,
  incompleteWork: optText,
  delayReasons: optText,
  siteConditions: optText,
  additionalNeeds: optText,
  progressPercent: z.number().int().min(0).max(100).optional(),
  wasteQty: z.number().min(0).nullable().optional(),
  wasteUnit: z.string().max(40).nullable().optional(),
  disposalNote: optText,
  actualHours: z.number().min(0).max(1000).optional(),
  lines: z.array(lineSchema).optional(),
  materials: z
    .array(
      z.object({
        materialId: z.string().min(1),
        quantity: z.number().min(0),
        kind: z.enum(['CONSUMED', 'RETURNED', 'LOSS']).default('CONSUMED'),
      }),
    )
    .optional(),
  machines: z.array(z.object({ equipmentId: z.string().min(1), hours: z.number().min(0) })).optional(),
});
export const reportAttachmentSchema = z.object({
  kind: z.enum(['REPORT_PHOTO_BEFORE', 'REPORT_PHOTO_AFTER', 'VIDEO', 'VOICE_NOTE', 'DOCUMENT', 'SITE_PHOTO']),
  url: z.string().min(1),
  name: z.string().min(1),
  mime: z.string().min(1),
});
export const voiceSchema = z.object({ transcript: z.string().max(10000).optional() });
export const submitSchema = z.object({
  customerName: z.string().trim().min(1, 'Customer name is required'),
  signatureDataUrl: signatureSchema,
});
export const returnSchema = z.object({ note: z.string().trim().min(1, 'A comment is required') });
export const approveSchema = z.object({ lines: z.array(lineSchema).optional() });
export const reportQuerySchema = z.object({
  status: z.enum(['DRAFT', 'SUBMITTED', 'RETURNED', 'APPROVED']).optional(),
  projectId: z.string().optional(),
  jobId: z.string().optional(),
});

const detailInclude = {
  project: true,
  team: true,
  submittedBy: true,
  reviewer: true,
  job: true,
  lines: { include: { servicePosition: true }, orderBy: { servicePosition: { posNo: 'asc' } } },
  materials: { include: { material: true } },
  machines: { include: { equipment: true } },
  attachments: { orderBy: { createdAt: 'asc' } },
} satisfies Prisma.WorkReportInclude;

type ReportRow = Prisma.WorkReportGetPayload<{ include: typeof detailInclude }>;

@Injectable()
export class WorkReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifier: Notifier,
    private readonly numbers: NumberService,
    private readonly pdf: ReportPdfService,
    @Inject(ERP_GATEWAY) private readonly erp: ErpGateway,
    @Inject(AI_PROVIDER) private readonly ai: AiProvider,
    @Inject(SPEECH_TO_TEXT) private readonly stt: SpeechToText,
  ) {}

  // ───────────── mapping
  private summary(r: ReportRow) {
    return {
      id: r.id,
      number: r.number,
      date: ymd(r.date),
      status: r.status,
      progressPercent: r.progressPercent,
      actualHours: num(r.actualHours),
      project: projectRef(r.project),
      team: teamRef(r.team),
      submittedBy: refOf(r.submittedBy),
      submittedAt: r.submittedAt,
      approvedAt: r.approvedAt,
      erpTransferredAt: r.erpTransferredAt,
      pdfUrl: r.pdfUrl,
    };
  }

  private detail(r: ReportRow) {
    return {
      ...this.summary(r),
      jobId: r.jobId,
      projectId: r.projectId,
      teamId: r.teamId,
      submittedById: r.submittedById,
      comments: r.comments,
      incompleteWork: r.incompleteWork,
      delayReasons: r.delayReasons,
      siteConditions: r.siteConditions,
      additionalNeeds: r.additionalNeeds,
      wasteQty: numOrNull(r.wasteQty),
      wasteUnit: r.wasteUnit,
      disposalNote: r.disposalNote,
      voiceTranscript: r.voiceTranscript,
      aiDrafted: r.aiDrafted,
      customerName: r.customerName,
      signatureDataUrl: r.signatureDataUrl,
      signedAt: r.signedAt,
      reviewerId: r.reviewerId,
      reviewNote: r.reviewNote,
      createdAt: r.createdAt,
      job: { id: r.job.id, date: ymd(r.job.date), startTime: r.job.startTime },
      lines: r.lines.map((l) => ({
        id: l.id,
        quantity: num(l.quantity),
        hours: num(l.hours),
        servicePosition: {
          id: l.servicePosition.id,
          posNo: l.servicePosition.posNo,
          title: l.servicePosition.title,
          unit: l.servicePosition.unit,
          plannedQty: num(l.servicePosition.plannedQty),
          completedQty: num(l.servicePosition.completedQty),
        },
      })),
      materials: r.materials.map((m) => ({
        id: m.id,
        quantity: num(m.quantity),
        kind: m.kind,
        material: { id: m.material.id, name: m.material.name, unit: m.material.unit },
      })),
      machines: r.machines.map((m) => ({
        id: m.id,
        hours: num(m.hours),
        equipment: { id: m.equipment.id, name: m.equipment.name },
      })),
      attachments: r.attachments.map(attachmentDto),
      reviewer: r.reviewer ? refOf(r.reviewer) : null,
    };
  }

  private async load(id: string, user: AuthUser): Promise<ReportRow> {
    const r = await this.prisma.workReport.findUnique({ where: { id }, include: detailInclude });
    if (!r) throw new NotFoundException('Work report not found');
    if (isField(user) && r.teamId !== user.teamId) throw new ForbiddenException('This work report belongs to another team');
    return r;
  }

  private async detailById(id: string) {
    const r = await this.prisma.workReport.findUniqueOrThrow({ where: { id }, include: detailInclude });
    return this.detail(r);
  }

  private assertEditable(r: { status: string }) {
    if (r.status !== 'DRAFT' && r.status !== 'RETURNED') {
      throw new BadRequestException(`A work report in status ${r.status} can no longer be edited`);
    }
  }

  // ───────────── queries
  async list(user: AuthUser, q: z.infer<typeof reportQuerySchema>) {
    const where: Prisma.WorkReportWhereInput = {
      ...(q.status ? { status: q.status } : {}),
      ...(q.projectId ? { projectId: q.projectId } : {}),
      ...(q.jobId ? { jobId: q.jobId } : {}),
    };
    const teamId = teamIdOf(user);
    if (teamId) where.teamId = teamId;
    const rows = await this.prisma.workReport.findMany({
      where,
      include: detailInclude,
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
    });
    return rows.map((r) => this.summary(r));
  }

  async get(id: string, user: AuthUser) {
    return this.detail(await this.load(id, user));
  }

  // ───────────── draft
  async createForJob(jobId: string, user: AuthUser) {
    const job = await this.prisma.job.findUnique({ where: { id: jobId }, include: { positions: true } });
    if (!job) throw new NotFoundException('Job not found');
    if (isField(user) && job.teamId !== user.teamId) throw new ForbiddenException('This job belongs to another team');

    const existing = await this.prisma.workReport.findFirst({ where: { jobId }, orderBy: { createdAt: 'asc' } });
    if (existing) return this.detailById(existing.id);

    const entries = await this.prisma.timeEntry.findMany({
      where: { jobId, type: 'WORK' },
      select: { start: true, end: true },
    });
    const minutes = entries.reduce((s, e) => s + minutesBetween(e.start, e.end), 0);
    const actualHours = Math.round((minutes / 60) * 4) / 4;
    const number = await this.numbers.next('WR');
    const created = await this.prisma.workReport.create({
      data: {
        number,
        jobId,
        projectId: job.projectId,
        teamId: job.teamId,
        submittedById: user.id,
        date: job.date,
        status: 'DRAFT',
        actualHours,
        lines: { create: job.positions.map((p) => ({ servicePositionId: p.servicePositionId, quantity: 0, hours: 0 })) },
      },
    });
    await this.audit.log({ actorId: user.id, entity: 'WorkReport', entityId: created.id, action: 'CREATED', after: { number, jobId } });
    return this.detailById(created.id);
  }

  async patch(id: string, user: AuthUser, body: z.infer<typeof patchReportSchema>) {
    const r = await this.load(id, user);
    this.assertEditable(r);

    if (body.lines) {
      const ids = [...new Set(body.lines.map((l) => l.servicePositionId))];
      const n = await this.prisma.servicePosition.count({ where: { id: { in: ids }, projectId: r.projectId } });
      if (n !== ids.length) throw new BadRequestException('Unknown service position for this project');
    }
    if (body.materials) {
      const ids = [...new Set(body.materials.map((m) => m.materialId))];
      if ((await this.prisma.material.count({ where: { id: { in: ids } } })) !== ids.length) {
        throw new BadRequestException('Unknown material');
      }
    }
    if (body.machines) {
      const ids = [...new Set(body.machines.map((m) => m.equipmentId))];
      if ((await this.prisma.equipment.count({ where: { id: { in: ids } } })) !== ids.length) {
        throw new BadRequestException('Unknown machine or equipment');
      }
    }

    const { lines, materials, machines, ...scalars } = body;
    await this.prisma.$transaction(async (tx) => {
      await tx.workReport.update({ where: { id }, data: scalars });
      if (lines) {
        await tx.workReportLine.deleteMany({ where: { reportId: id } });
        await tx.workReportLine.createMany({ data: lines.map((l) => ({ reportId: id, ...l })) });
      }
      if (materials) {
        await tx.materialUsage.deleteMany({ where: { reportId: id } });
        await tx.materialUsage.createMany({
          data: materials.map((m) => ({ reportId: id, projectId: r.projectId, ...m })),
        });
      }
      if (machines) {
        await tx.machineUsage.deleteMany({ where: { reportId: id } });
        await tx.machineUsage.createMany({ data: machines.map((m) => ({ reportId: id, ...m })) });
      }
    });
    return this.detailById(id);
  }

  async addAttachment(id: string, user: AuthUser, body: z.infer<typeof reportAttachmentSchema>) {
    const r = await this.load(id, user);
    if (r.status === 'APPROVED') throw new BadRequestException('This work report is already approved');
    const a = await this.prisma.attachment.create({
      data: { ...body, workReportId: id, jobId: r.jobId, projectId: r.projectId, uploadedById: user.id },
    });
    return attachmentDto(a);
  }

  async voice(id: string, user: AuthUser, body: z.infer<typeof voiceSchema>) {
    const r = await this.load(id, user);
    this.assertEditable(r);
    const { transcript } = await this.stt.transcribe({ hint: body.transcript, userName: user.name });
    const structured = await this.ai.structureReport(transcript);
    const { tokens, ...rest } = structured;
    // only text fields are ever suggested
    const suggested: { comments?: string; siteConditions?: string; incompleteWork?: string; delayReasons?: string } = {};
    for (const k of ['comments', 'siteConditions', 'incompleteWork', 'delayReasons'] as const) {
      if (rest[k]) suggested[k] = rest[k];
    }
    await this.prisma.workReport.update({ where: { id }, data: { voiceTranscript: transcript, aiDrafted: true } });
    await this.audit.log({
      actorId: user.id,
      entity: 'WorkReport',
      entityId: id,
      action: 'AI_VOICE_DRAFT',
      before: { voiceTranscript: r.voiceTranscript, aiDrafted: r.aiDrafted },
      after: { voiceTranscript: transcript, aiDrafted: true, suggested },
      source: 'AI',
    });
    await this.prisma.aiInteraction.create({
      data: {
        userId: user.id,
        input: transcript,
        inputMode: 'VOICE',
        intent: 'WORK_REPORT_FROM_VOICE',
        response: JSON.stringify(suggested),
        action: { reportId: id, suggested },
        actionStatus: 'PROPOSED',
        tokens,
        costCents: Math.max(1, Math.round(tokens / 1000)),
      },
    });
    return { transcript, suggested };
  }

  // ───────────── workflow
  async submit(id: string, user: AuthUser, body: z.infer<typeof submitSchema>) {
    const r = await this.load(id, user);
    this.assertEditable(r);
    const now = new Date();
    await this.prisma.workReport.update({
      where: { id },
      data: {
        status: 'SUBMITTED',
        customerName: body.customerName,
        signatureDataUrl: body.signatureDataUrl,
        signedAt: now,
        submittedAt: now,
        submittedById: user.id,
        reviewNote: null,
      },
    });
    await this.audit.log({
      actorId: user.id,
      entity: 'WorkReport',
      entityId: id,
      action: 'SUBMITTED',
      before: { status: r.status },
      after: { status: 'SUBMITTED', customerName: body.customerName },
    });
    await this.notifier.notifyRole('OFFICE_STAFF', {
      kind: 'WORK_REPORT_SUBMITTED',
      title: `Work report ${r.number} submitted`,
      body: `${r.project.name} (${r.team.name}) is ready for review.`,
      link: `/office/work-reports/${id}`,
    });
    return this.detailById(id);
  }

  async returnReport(id: string, user: AuthUser, body: z.infer<typeof returnSchema>) {
    const r = await this.load(id, user);
    if (r.status !== 'SUBMITTED') throw new BadRequestException('Only submitted work reports can be returned');
    await this.prisma.workReport.update({
      where: { id },
      data: { status: 'RETURNED', reviewNote: body.note, reviewerId: user.id },
    });
    await this.audit.log({
      actorId: user.id,
      entity: 'WorkReport',
      entityId: id,
      action: 'RETURNED',
      before: { status: r.status },
      after: { status: 'RETURNED', reviewNote: body.note },
    });
    await this.notifier.notifyTeamLeader(r.teamId, {
      kind: 'WORK_REPORT_RETURNED',
      title: `Work report ${r.number} returned`,
      body: body.note,
      link: `/app/jobs/${r.jobId}/report`,
      urgent: true,
    });
    return this.detailById(id);
  }

  async approve(id: string, user: AuthUser, body: z.infer<typeof approveSchema>) {
    const r = await this.load(id, user);
    if (r.status !== 'SUBMITTED') throw new BadRequestException('Only submitted work reports can be approved');

    if (body.lines?.length) {
      const ids = [...new Set(body.lines.map((l) => l.servicePositionId))];
      const n = await this.prisma.servicePosition.count({ where: { id: { in: ids }, projectId: r.projectId } });
      if (n !== ids.length) throw new BadRequestException('Unknown service position for this project');
    }

    const now = new Date();
    const beforeLines = r.lines.map((l) => ({ servicePositionId: l.servicePositionId, quantity: num(l.quantity), hours: num(l.hours) }));

    const finalLines = await this.prisma.$transaction(async (tx) => {
      // re-check inside the transaction to avoid double approval
      const fresh = await tx.workReport.updateMany({
        where: { id, status: 'SUBMITTED' },
        data: { status: 'APPROVED', reviewerId: user.id, approvedAt: now },
      });
      if (!fresh.count) throw new BadRequestException('This work report was already processed');

      for (const c of body.lines ?? []) {
        const line = r.lines.find((l) => l.servicePositionId === c.servicePositionId);
        if (line) await tx.workReportLine.update({ where: { id: line.id }, data: { quantity: c.quantity, hours: c.hours } });
        else await tx.workReportLine.create({ data: { reportId: id, ...c } });
      }
      const lines = await tx.workReportLine.findMany({ where: { reportId: id } });
      for (const l of lines) {
        if (num(l.quantity) > 0) {
          await tx.servicePosition.update({
            where: { id: l.servicePositionId },
            data: { completedQty: { increment: l.quantity } },
          });
        }
      }
      const usages = await tx.materialUsage.findMany({ where: { reportId: id, kind: 'CONSUMED' } });
      for (const u of usages) {
        const mat = await tx.material.findUniqueOrThrow({ where: { id: u.materialId } });
        await tx.material.update({
          where: { id: u.materialId },
          data: { stockQty: Math.max(0, round2(num(mat.stockQty) - num(u.quantity))) },
        });
      }
      await tx.job.update({ where: { id: r.jobId }, data: { status: 'DONE' } });
      return lines;
    });

    if (body.lines?.length) {
      await this.audit.log({
        actorId: user.id,
        entity: 'WorkReport',
        entityId: id,
        action: 'LINES_CORRECTED',
        before: { lines: beforeLines },
        after: { lines: finalLines.map((l) => ({ servicePositionId: l.servicePositionId, quantity: num(l.quantity), hours: num(l.hours) })) },
      });
    }

    // PDF + ERP transfer
    const full = await this.prisma.workReport.findUniqueOrThrow({
      where: { id },
      include: { ...detailInclude, project: { include: { customer: true } } },
    });
    const pdfUrl = await this.pdf.generate({
      number: full.number,
      projectName: full.project.name,
      projectErpNumber: full.project.erpNumber,
      customerName: full.project.customer.name,
      date: full.date,
      teamName: full.team.name,
      submittedBy: full.submittedBy.name,
      progressPercent: full.progressPercent,
      actualHours: num(full.actualHours),
      lines: full.lines.map((l) => ({
        posNo: l.servicePosition.posNo,
        title: l.servicePosition.title,
        unit: l.servicePosition.unit,
        quantity: num(l.quantity),
        hours: num(l.hours),
      })),
      materials: full.materials.map((m) => ({ name: m.material.name, unit: m.material.unit, quantity: num(m.quantity), kind: m.kind })),
      machines: full.machines.map((m) => ({ name: m.equipment.name, hours: num(m.hours) })),
      wasteQty: numOrNull(full.wasteQty),
      wasteUnit: full.wasteUnit,
      disposalNote: full.disposalNote,
      comments: full.comments,
      siteConditions: full.siteConditions,
      incompleteWork: full.incompleteWork,
      delayReasons: full.delayReasons,
      additionalNeeds: full.additionalNeeds,
      signedCustomerName: full.customerName,
      signatureDataUrl: full.signatureDataUrl,
      signedAt: full.signedAt,
      approvedBy: user.name,
      approvedAt: now,
    });
    const erp = await this.erp.transferWorkReport({
      number: full.number,
      projectErpNumber: full.project.erpNumber,
      payload: {
        reportId: id,
        date: ymd(full.date),
        actualHours: num(full.actualHours),
        progressPercent: full.progressPercent,
        lines: full.lines.map((l) => ({ position: l.servicePosition.posNo, quantity: num(l.quantity), hours: num(l.hours) })),
        pdfUrl,
      },
    });
    await this.prisma.workReport.update({ where: { id }, data: { pdfUrl, erpTransferredAt: new Date() } });
    await this.audit.log({
      actorId: user.id,
      entity: 'WorkReport',
      entityId: id,
      action: 'APPROVED',
      before: { status: 'SUBMITTED' },
      after: { status: 'APPROVED', pdfUrl, erpRef: erp.erpRef },
    });
    await this.notifier.notifyTeam(r.teamId, {
      kind: 'WORK_REPORT_APPROVED',
      title: `Work report ${r.number} approved`,
      body: `${r.project.name}: approved and transferred to GrünERP.`,
      link: `/app/jobs/${r.jobId}/report`,
    });
    return this.detailById(id);
  }
}
