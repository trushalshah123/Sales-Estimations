import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { z } from 'zod';
import type { Prisma } from '../generated/prisma/client.js';
import type { AuthUser } from '../core/auth.js';
import { PrismaService } from '../core/prisma.service.js';
import { AuditService, Notifier } from '../core/services.js';
import { projectRef, ReportsAccess, refOf, signatureSchema } from './reports.shared.js';

export const QUALITY_TEMPLATE = [
  'Site clean and safe',
  'Surfaces level and compacted',
  'Edges and joints finished',
  'Plants watered / lawn rolled',
  'Drainage works',
  'Waste removed and disposal documented',
];

export const qualityCheckSchema = z.object({
  items: z.array(z.object({ label: z.string().trim().min(1), ok: z.boolean(), note: z.string().max(1000).optional() })).min(1),
  note: z.string().max(2000).optional(),
});
export const createIssueSchema = z.object({
  type: z.enum(['DEFECT', 'COMPLAINT', 'FOLLOW_UP', 'UNFINISHED']),
  description: z.string().trim().min(1, 'Please describe the issue').max(3000),
});
export const issueQuerySchema = z.object({ status: z.enum(['OPEN', 'RESOLVED']).optional() });
export const patchIssueSchema = z.object({ status: z.enum(['OPEN', 'RESOLVED']) });
export const acceptanceSchema = z.object({
  customerName: z.string().trim().min(1, 'Customer name is required'),
  signatureDataUrl: signatureSchema,
  remarks: z.string().max(3000).optional(),
});

const issueInclude = { project: true, reportedBy: true } satisfies Prisma.ProjectIssueInclude;
type IssueRow = Prisma.ProjectIssueGetPayload<{ include: typeof issueInclude }>;
type CheckItems = { label: string; ok: boolean; note?: string }[];

@Injectable()
export class QualityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: ReportsAccess,
    private readonly audit: AuditService,
    private readonly notifier: Notifier,
  ) {}

  private issueDto(i: IssueRow) {
    return {
      id: i.id,
      type: i.type,
      description: i.description,
      status: i.status,
      createdAt: i.createdAt,
      project: projectRef(i.project),
      reportedBy: refOf(i.reportedBy),
    };
  }

  private acceptance(p: { acceptedAt: Date | null; acceptedBy: string | null; acceptanceRemarks: string | null; acceptanceSignature: string | null }) {
    if (!p.acceptedAt) return null;
    return { acceptedAt: p.acceptedAt, acceptedBy: p.acceptedBy, remarks: p.acceptanceRemarks, hasSignature: !!p.acceptanceSignature };
  }

  private checkDto(c: { id: string; passed: boolean; note: string | null; items: unknown; createdAt: Date; checkedBy: { id: string; name: string } }) {
    return { id: c.id, passed: c.passed, note: c.note, items: c.items as CheckItems, createdAt: c.createdAt, checkedBy: refOf(c.checkedBy) };
  }

  async overview(user: AuthUser, projectId: string) {
    const project = await this.access.assertProjectAccess(user, projectId);
    const [checks, issues] = await Promise.all([
      this.prisma.qualityCheck.findMany({ where: { projectId }, include: { checkedBy: true }, orderBy: { createdAt: 'desc' } }),
      this.prisma.projectIssue.findMany({ where: { projectId }, include: issueInclude, orderBy: { createdAt: 'desc' } }),
    ]);
    return {
      template: QUALITY_TEMPLATE,
      checks: checks.map((c) => this.checkDto(c)),
      issues: issues.map((i) => this.issueDto(i)),
      acceptance: this.acceptance(project),
    };
  }

  async createCheck(user: AuthUser, projectId: string, body: z.infer<typeof qualityCheckSchema>) {
    const project = await this.access.assertProjectAccess(user, projectId);
    const passed = body.items.every((i) => i.ok);
    const c = await this.prisma.qualityCheck.create({
      data: { projectId, checkedById: user.id, items: body.items, passed, note: body.note },
      include: { checkedBy: true },
    });
    await this.audit.log({ actorId: user.id, entity: 'QualityCheck', entityId: c.id, action: 'CREATED', after: { projectId, passed } });
    if (!passed) {
      await this.notifier.notifyRole('OPERATIONAL_MANAGER', {
        kind: 'QUALITY_CHECK_FAILED',
        title: `Quality control failed: ${project.name}`,
        body: body.items.filter((i) => !i.ok).map((i) => i.label).join(', '),
        link: `/manager/projects/${projectId}`,
      });
    }
    return this.checkDto(c);
  }

  async createIssue(user: AuthUser, projectId: string, body: z.infer<typeof createIssueSchema>) {
    const project = await this.access.assertProjectAccess(user, projectId);
    const i = await this.prisma.projectIssue.create({
      data: { projectId, type: body.type, description: body.description, reportedById: user.id },
      include: issueInclude,
    });
    await this.prisma.task.create({
      data: {
        type: body.type === 'DEFECT' ? 'DEFECT' : body.type === 'COMPLAINT' ? 'COMPLAINT' : 'FOLLOW_UP',
        title: `${body.type.charAt(0) + body.type.slice(1).toLowerCase().replace('_', ' ')}: ${project.name}`,
        description: body.description,
        projectId,
        createdById: user.id,
        assigneeRole: 'OPERATIONAL_MANAGER',
      },
    });
    await this.audit.log({ actorId: user.id, entity: 'ProjectIssue', entityId: i.id, action: 'CREATED', after: { projectId, type: body.type } });
    await this.notifier.notifyRole('OPERATIONAL_MANAGER', {
      kind: 'PROJECT_ISSUE',
      title: `${body.type.toLowerCase().replace('_', ' ')} reported: ${project.name}`,
      body: body.description.slice(0, 160),
      link: `/manager/projects/${projectId}`,
      urgent: body.type === 'COMPLAINT',
    }, user.id);
    return this.issueDto(i);
  }

  async listIssues(q: z.infer<typeof issueQuerySchema>) {
    const rows = await this.prisma.projectIssue.findMany({
      where: q.status ? { status: q.status } : {},
      include: issueInclude,
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((i) => this.issueDto(i));
  }

  async patchIssue(id: string, user: AuthUser, status: 'OPEN' | 'RESOLVED') {
    const i = await this.prisma.projectIssue.findUnique({ where: { id } });
    if (!i) throw new NotFoundException('Issue not found');
    const u = await this.prisma.projectIssue.update({ where: { id }, data: { status }, include: issueInclude });
    await this.audit.log({ actorId: user.id, entity: 'ProjectIssue', entityId: id, action: 'STATUS_CHANGED', before: { status: i.status }, after: { status } });
    return this.issueDto(u);
  }

  async accept(user: AuthUser, projectId: string, body: z.infer<typeof acceptanceSchema>) {
    const project = await this.access.assertProjectAccess(user, projectId);
    if (project.acceptedAt) throw new BadRequestException('This project has already been accepted');
    const now = new Date();
    const updated = await this.prisma.project.update({
      where: { id: projectId },
      data: {
        acceptedAt: now,
        acceptedBy: body.customerName,
        acceptanceSignature: body.signatureDataUrl,
        acceptanceRemarks: body.remarks,
        status: 'COMPLETED',
      },
    });
    await this.audit.log({
      actorId: user.id,
      entity: 'Project',
      entityId: projectId,
      action: 'ACCEPTED',
      before: { status: project.status },
      after: { status: 'COMPLETED', acceptedBy: body.customerName, acceptedAt: now.toISOString(), remarks: body.remarks },
    });
    await this.notifier.notifyRole('OPERATIONAL_MANAGER', {
      kind: 'PROJECT_ACCEPTED',
      title: `Final project acceptance: ${project.name}`,
      body: `${body.customerName} accepted the project${body.remarks ? ` (remarks: ${body.remarks.slice(0, 100)})` : ''}.`,
      link: `/manager/projects/${projectId}`,
    });
    return this.acceptance(updated);
  }
}
