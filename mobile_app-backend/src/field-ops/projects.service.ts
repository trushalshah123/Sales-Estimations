import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { z } from 'zod';
import type { Prisma } from '../generated/prisma/client.js';
import { ChecklistCategory, ProjectStatus } from '../generated/prisma/enums.js';
import { isField, teamIdOf, type AuthUser } from '../core/auth.js';
import { PrismaService } from '../core/prisma.service.js';
import { AuditService, HoursService } from '../core/services.js';
import { num, round2, toDateOnly, ymd } from '../core/util.js';
import { attachmentDto, checklistItemDto, customerDto, equipmentBrief, materialDto } from './mappers.js';

export const checklistItemSchema = z.object({
  category: z.enum(ChecklistCategory),
  name: z.string().trim().min(1),
  quantity: z.number().positive(),
  unit: z.string().trim().min(1),
});
export const checklistItemPatchSchema = checklistItemSchema.partial();
export const materialNeedSchema = z.object({ materialId: z.string().min(1), plannedQty: z.number().positive() });
export const equipmentNeedSchema = z.object({ equipmentId: z.string().min(1), date: z.string().regex(/^\d{4}-\d{2}-\d{2}/) });

type ProjectWithPositions = Prisma.ProjectGetPayload<{ include: { customer: true; positions: true } }>;

@Injectable()
export class ProjectsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly hours: HoursService,
    private readonly audit: AuditService,
  ) {}

  private async assertProjectAccess(user: AuthUser, projectId: string) {
    if (!isField(user)) return;
    const teamId = teamIdOf(user)!;
    const job = await this.prisma.job.findFirst({ where: { projectId, teamId }, select: { id: true } });
    if (!job) throw new ForbiddenException('This project is not assigned to your team');
  }

  private progress(p: ProjectWithPositions) {
    const totalHours = p.positions.reduce((s, x) => s + num(x.plannedHours), 0);
    if (!totalHours) return 0;
    const done = p.positions.reduce((s, x) => {
      const planned = num(x.plannedQty);
      const ratio = planned > 0 ? Math.min(1, num(x.completedQty) / planned) : 0;
      return s + ratio * num(x.plannedHours);
    }, 0);
    return Math.max(0, Math.min(100, Math.round((done / totalHours) * 100)));
  }

  private async summaries(rows: ProjectWithPositions[]) {
    const ids = rows.map((r) => r.id);
    const [hours, issues] = await Promise.all([
      this.hours.manyProjectHours(ids),
      this.prisma.projectIssue.groupBy({ by: ['projectId'], where: { projectId: { in: ids }, status: 'OPEN' }, _count: { _all: true } }),
    ]);
    const openIssues = new Map(issues.map((i) => [i.projectId, i._count._all]));
    return rows.map((p) => {
      const h = hours.get(p.id);
      return {
        id: p.id,
        erpNumber: p.erpNumber,
        name: p.name,
        customerName: p.customer.name,
        city: p.city,
        status: p.status,
        startDate: ymd(p.startDate),
        endDate: ymd(p.endDate),
        plannedHours: num(p.plannedHours),
        actualHours: h?.actualHours ?? 0,
        progressPercent: this.progress(p),
        openIssues: openIssues.get(p.id) ?? 0,
        overrun: h?.status ?? 'OK',
      };
    });
  }

  async list(user: AuthUser, status?: string) {
    const where: Prisma.ProjectWhereInput = {};
    if (status) {
      if (!z.enum(ProjectStatus).safeParse(status).success) throw new BadRequestException('Unknown project status');
      where.status = status as ProjectStatus;
    }
    if (isField(user)) where.jobs = { some: { teamId: teamIdOf(user)! } };
    const rows = await this.prisma.project.findMany({
      where,
      include: { customer: true, positions: true },
      orderBy: [{ startDate: 'asc' }, { name: 'asc' }],
    });
    return this.summaries(rows);
  }

  async detail(user: AuthUser, id: string) {
    const p = await this.prisma.project.findUnique({
      where: { id },
      include: {
        customer: true,
        positions: { orderBy: { posNo: 'asc' } },
        checklistItems: { orderBy: [{ category: 'asc' }, { name: 'asc' }] },
        materialNeeds: { include: { material: true } },
        equipmentNeeds: { include: { equipment: true }, orderBy: { date: 'asc' } },
        attachments: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!p) throw new NotFoundException('Project not found');
    await this.assertProjectAccess(user, id);
    const [[summary], byPos] = await Promise.all([this.summaries([p]), this.hours.actualHoursByPosition(id)]);
    return {
      ...summary,
      description: p.description,
      address: p.address,
      customer: customerDto(p.customer),
      positions: p.positions.map((x) => ({
        id: x.id,
        posNo: x.posNo,
        title: x.title,
        unit: x.unit,
        plannedQty: num(x.plannedQty),
        completedQty: num(x.completedQty),
        remainingQty: Math.max(0, round2(num(x.plannedQty) - num(x.completedQty))),
        plannedHours: num(x.plannedHours),
        actualHours: round2(byPos.get(x.id) ?? 0),
      })),
      checklistItems: p.checklistItems.map(checklistItemDto),
      materialNeeds: p.materialNeeds.map((n) => ({ id: n.id, plannedQty: num(n.plannedQty), material: materialDto(n.material) })),
      equipmentNeeds: p.equipmentNeeds.map((n) => ({ id: n.id, date: ymd(n.date), equipment: equipmentBrief(n.equipment) })),
      attachments: p.attachments.filter((a) => !a.workReportId && !a.additionalWorkId).map(attachmentDto),
      acceptance: p.acceptedAt
        ? { acceptedAt: p.acceptedAt.toISOString(), acceptedBy: p.acceptedBy, remarks: p.acceptanceRemarks }
        : null,
    };
  }

  // ───────────── checklist template items
  private async requireProject(id: string) {
    const p = await this.prisma.project.findUnique({ where: { id }, select: { id: true } });
    if (!p) throw new NotFoundException('Project not found');
  }

  async listChecklistItems(projectId: string) {
    await this.requireProject(projectId);
    const rows = await this.prisma.checklistTemplateItem.findMany({ where: { projectId }, orderBy: [{ category: 'asc' }, { name: 'asc' }] });
    return rows.map(checklistItemDto);
  }

  async createChecklistItem(user: AuthUser, projectId: string, body: z.infer<typeof checklistItemSchema>) {
    await this.requireProject(projectId);
    const row = await this.prisma.checklistTemplateItem.create({ data: { projectId, ...body } });
    await this.audit.log({ actorId: user.id, entity: 'ChecklistTemplateItem', entityId: row.id, action: 'CREATE', after: checklistItemDto(row) });
    return checklistItemDto(row);
  }

  async updateChecklistItem(user: AuthUser, id: string, body: z.infer<typeof checklistItemPatchSchema>) {
    const before = await this.prisma.checklistTemplateItem.findUnique({ where: { id } });
    if (!before) throw new NotFoundException('Checklist item not found');
    const row = await this.prisma.checklistTemplateItem.update({ where: { id }, data: body });
    await this.audit.log({ actorId: user.id, entity: 'ChecklistTemplateItem', entityId: id, action: 'UPDATE', before: checklistItemDto(before), after: checklistItemDto(row) });
    return checklistItemDto(row);
  }

  async deleteChecklistItem(user: AuthUser, id: string) {
    const before = await this.prisma.checklistTemplateItem.findUnique({ where: { id } });
    if (!before) throw new NotFoundException('Checklist item not found');
    await this.prisma.checklistTemplateItem.delete({ where: { id } });
    await this.audit.log({ actorId: user.id, entity: 'ChecklistTemplateItem', entityId: id, action: 'DELETE', before: checklistItemDto(before) });
    return { ok: true };
  }

  // ───────────── material / equipment needs
  async addMaterialNeed(user: AuthUser, projectId: string, body: z.infer<typeof materialNeedSchema>) {
    await this.requireProject(projectId);
    const material = await this.prisma.material.findUnique({ where: { id: body.materialId } });
    if (!material) throw new NotFoundException('Material not found');
    const row = await this.prisma.projectMaterialRequirement.create({
      data: { projectId, materialId: body.materialId, plannedQty: body.plannedQty },
    });
    await this.audit.log({ actorId: user.id, entity: 'ProjectMaterialRequirement', entityId: row.id, action: 'CREATE', after: { projectId, ...body } });
    return { id: row.id, plannedQty: num(row.plannedQty), material: materialDto(material) };
  }

  async removeMaterialNeed(user: AuthUser, id: string) {
    const row = await this.prisma.projectMaterialRequirement.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Material need not found');
    await this.prisma.projectMaterialRequirement.delete({ where: { id } });
    await this.audit.log({ actorId: user.id, entity: 'ProjectMaterialRequirement', entityId: id, action: 'DELETE', before: { projectId: row.projectId, materialId: row.materialId, plannedQty: num(row.plannedQty) } });
    return { ok: true };
  }

  async addEquipmentNeed(user: AuthUser, projectId: string, body: z.infer<typeof equipmentNeedSchema>) {
    await this.requireProject(projectId);
    const equipment = await this.prisma.equipment.findUnique({ where: { id: body.equipmentId } });
    if (!equipment) throw new NotFoundException('Equipment not found');
    const date = toDateOnly(body.date);
    const row = await this.prisma.projectEquipmentRequirement.create({ data: { projectId, equipmentId: body.equipmentId, date } });
    await this.audit.log({ actorId: user.id, entity: 'ProjectEquipmentRequirement', entityId: row.id, action: 'CREATE', after: { projectId, equipmentId: body.equipmentId, date: ymd(date) } });
    return { id: row.id, date: ymd(row.date), equipment: equipmentBrief(equipment) };
  }

  async removeEquipmentNeed(user: AuthUser, id: string) {
    const row = await this.prisma.projectEquipmentRequirement.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Equipment need not found');
    await this.prisma.projectEquipmentRequirement.delete({ where: { id } });
    await this.audit.log({ actorId: user.id, entity: 'ProjectEquipmentRequirement', entityId: id, action: 'DELETE', before: { projectId: row.projectId, equipmentId: row.equipmentId, date: ymd(row.date) } });
    return { ok: true };
  }
}
