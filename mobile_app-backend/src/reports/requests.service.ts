import { BadRequestException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { z } from 'zod';
import type { Prisma } from '../generated/prisma/client.js';
import { isField, teamIdOf, type AuthUser } from '../core/auth.js';
import { ERP_GATEWAY, type ErpGateway } from '../core/integrations/index.js';
import { PrismaService } from '../core/prisma.service.js';
import { AuditService, Notifier, NumberService } from '../core/services.js';
import { num } from '../core/util.js';
import { projectRef, ReportsAccess, refOf } from './reports.shared.js';

export const materialQuerySchema = z.object({ status: z.enum(['REQUESTED', 'ORDERED', 'DELIVERED', 'REJECTED']).optional() });
export const createMaterialRequestSchema = z.object({
  projectId: z.string().min(1),
  items: z.array(z.object({ materialId: z.string().min(1), quantity: z.number().positive() })).min(1, 'Add at least one material'),
  urgent: z.boolean().optional(),
  isAdditional: z.boolean().optional(),
  note: z.string().max(2000).optional(),
});
export const patchMaterialRequestSchema = z.object({ status: z.enum(['REQUESTED', 'ORDERED', 'DELIVERED', 'REJECTED']) });

export const defectQuerySchema = z.object({ status: z.enum(['OPEN', 'IN_REPAIR', 'RESOLVED']).optional() });
export const createDefectSchema = z.object({
  kind: z.enum(['DEFECTIVE_MACHINE', 'MISSING_TOOL', 'DAMAGED_EQUIPMENT']),
  equipmentId: z.string().min(1).optional(),
  itemName: z.string().trim().min(1).max(200).optional(),
  description: z.string().trim().min(1, 'Please describe the problem').max(2000),
});
export const patchDefectSchema = z.object({ status: z.enum(['OPEN', 'IN_REPAIR', 'RESOLVED']) });

const requestInclude = {
  project: true,
  requestedBy: true,
  items: { include: { material: true } },
} satisfies Prisma.MaterialRequestInclude;
type RequestRow = Prisma.MaterialRequestGetPayload<{ include: typeof requestInclude }>;

const defectInclude = { equipment: true, reportedBy: true } satisfies Prisma.DefectReportInclude;
type DefectRow = Prisma.DefectReportGetPayload<{ include: typeof defectInclude }>;

@Injectable()
export class MaterialRequestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: ReportsAccess,
    private readonly audit: AuditService,
    private readonly notifier: Notifier,
    private readonly numbers: NumberService,
    @Inject(ERP_GATEWAY) private readonly erp: ErpGateway,
  ) {}

  private dto(r: RequestRow) {
    return {
      id: r.id,
      number: r.number,
      status: r.status,
      urgent: r.urgent,
      isAdditional: r.isAdditional,
      note: r.note,
      erpPurchaseRef: r.erpPurchaseRef,
      createdAt: r.createdAt,
      project: projectRef(r.project),
      requestedBy: refOf(r.requestedBy),
      items: r.items.map((i) => ({
        id: i.id,
        quantity: num(i.quantity),
        material: { id: i.material.id, name: i.material.name, unit: i.material.unit, erpNo: i.material.erpNo },
      })),
    };
  }

  async list(user: AuthUser, q: z.infer<typeof materialQuerySchema>) {
    const teamId = teamIdOf(user);
    const rows = await this.prisma.materialRequest.findMany({
      where: { ...(q.status ? { status: q.status } : {}), ...(teamId ? { requestedBy: { teamId } } : {}) },
      include: requestInclude,
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((r) => this.dto(r));
  }

  async create(user: AuthUser, body: z.infer<typeof createMaterialRequestSchema>) {
    const project = await this.access.assertProjectAccess(user, body.projectId);
    const ids = [...new Set(body.items.map((i) => i.materialId))];
    const materials = await this.prisma.material.findMany({ where: { id: { in: ids } } });
    if (materials.length !== ids.length) throw new BadRequestException('Unknown material');

    const number = await this.numbers.next('MR');
    const created = await this.prisma.materialRequest.create({
      data: {
        number,
        projectId: project.id,
        requestedById: user.id,
        urgent: body.urgent ?? false,
        isAdditional: body.isAdditional ?? false,
        note: body.note,
        items: { create: body.items.map((i) => ({ materialId: i.materialId, quantity: i.quantity })) },
      },
      include: requestInclude,
    });
    const summary = created.items.map((i) => `${num(i.quantity)} ${i.material.unit} ${i.material.name}`).join(', ');
    await this.prisma.task.create({
      data: {
        type: 'MATERIAL_REQUEST',
        title: `Material request ${number} — ${project.name}`,
        description: `${user.name} requests: ${summary}.${body.note ? ` Note: ${body.note}` : ''}`,
        projectId: project.id,
        createdById: user.id,
        assigneeRole: 'OFFICE_STAFF',
      },
    });
    await this.audit.log({ actorId: user.id, entity: 'MaterialRequest', entityId: created.id, action: 'CREATED', after: { number, items: summary } });
    await this.notifier.notifyRole('OFFICE_STAFF', {
      kind: 'MATERIAL_REQUEST',
      title: `${body.urgent ? 'Urgent material' : 'Material'} request ${number}`,
      body: `${project.name}: ${summary}`,
      link: '/office/requests',
      urgent: body.urgent,
    });
    return this.dto(created);
  }

  async setStatus(id: string, user: AuthUser, status: z.infer<typeof patchMaterialRequestSchema>['status']) {
    const r = await this.prisma.materialRequest.findUnique({ where: { id }, include: requestInclude });
    if (!r) throw new NotFoundException('Material request not found');
    let erpPurchaseRef = r.erpPurchaseRef;
    if (status === 'ORDERED' && !erpPurchaseRef) {
      const res = await this.erp.createPurchaseRequest({
        number: r.number,
        projectErpNumber: r.project.erpNumber,
        items: r.items.map((i) => ({ erpNo: i.material.erpNo, quantity: num(i.quantity) })),
      });
      erpPurchaseRef = res.erpRef;
    }
    await this.prisma.materialRequest.update({ where: { id }, data: { status, erpPurchaseRef } });
    // keep the office task in step
    await this.prisma.task.updateMany({
      where: { type: 'MATERIAL_REQUEST', title: { startsWith: `Material request ${r.number}` } },
      data: { status: status === 'ORDERED' ? 'IN_PROGRESS' : status === 'REQUESTED' ? 'OPEN' : 'DONE', ...(erpPurchaseRef ? { erpRef: erpPurchaseRef } : {}) },
    });
    await this.audit.log({
      actorId: user.id,
      entity: 'MaterialRequest',
      entityId: id,
      action: 'STATUS_CHANGED',
      before: { status: r.status, erpPurchaseRef: r.erpPurchaseRef },
      after: { status, erpPurchaseRef },
    });
    await this.notifier.notify([r.requestedById], {
      kind: 'MATERIAL_REQUEST_STATUS',
      title: `Material request ${r.number} ${status.toLowerCase()}`,
      body: status === 'ORDERED' ? `Ordered in GrünERP (${erpPurchaseRef}).` : `Status: ${status.toLowerCase()}.`,
      link: '/app/requests',
    });
    const fresh = await this.prisma.materialRequest.findUniqueOrThrow({ where: { id }, include: requestInclude });
    return this.dto(fresh);
  }
}

@Injectable()
export class DefectsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifier: Notifier,
  ) {}

  private dto(d: DefectRow) {
    return {
      id: d.id,
      kind: d.kind,
      itemName: d.itemName,
      description: d.description,
      status: d.status,
      createdAt: d.createdAt,
      equipment: d.equipment ? refOf(d.equipment) : null,
      reportedBy: refOf(d.reportedBy),
    };
  }

  async list(user: AuthUser, q: z.infer<typeof defectQuerySchema>) {
    const teamId = teamIdOf(user);
    const rows = await this.prisma.defectReport.findMany({
      where: { ...(q.status ? { status: q.status } : {}), ...(teamId ? { reportedBy: { teamId } } : {}) },
      include: defectInclude,
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((d) => this.dto(d));
  }

  async create(user: AuthUser, body: z.infer<typeof createDefectSchema>) {
    let equipmentName: string | null = null;
    if (body.equipmentId) {
      const eq = await this.prisma.equipment.findUnique({ where: { id: body.equipmentId } });
      if (!eq) throw new NotFoundException('Equipment not found');
      if (isField(user) && eq.teamId && eq.teamId !== user.teamId) throw new ForbiddenException('This equipment belongs to another team');
      equipmentName = eq.name;
    }
    if (!body.equipmentId && !body.itemName) throw new BadRequestException('Choose the equipment or enter an item name');
    const itemName = body.itemName ?? equipmentName;

    const created = await this.prisma.defectReport.create({
      data: {
        kind: body.kind,
        equipmentId: body.equipmentId,
        itemName,
        description: body.description,
        reportedById: user.id,
      },
      include: defectInclude,
    });
    if (body.kind === 'DEFECTIVE_MACHINE' && body.equipmentId) {
      await this.prisma.equipment.update({ where: { id: body.equipmentId }, data: { status: 'DEFECTIVE' } });
    }
    await this.prisma.task.create({
      data: {
        type: 'DEFECT',
        title: `${body.kind === 'MISSING_TOOL' ? 'Missing tool' : body.kind === 'DAMAGED_EQUIPMENT' ? 'Damaged equipment' : 'Defective machine'}: ${itemName}`,
        description: body.description,
        createdById: user.id,
        assigneeRole: 'OPERATIONAL_MANAGER',
      },
    });
    await this.audit.log({ actorId: user.id, entity: 'DefectReport', entityId: created.id, action: 'CREATED', after: { kind: body.kind, itemName } });
    await this.notifier.notifyRole('OPERATIONAL_MANAGER', {
      kind: 'DEFECT',
      title: `Problem reported: ${itemName}`,
      body: `${user.name}: ${body.description}`,
      link: '/manager/equipment',
      urgent: body.kind === 'DEFECTIVE_MACHINE',
    });
    return this.dto(created);
  }

  async setStatus(id: string, user: AuthUser, status: z.infer<typeof patchDefectSchema>['status']) {
    const d = await this.prisma.defectReport.findUnique({ where: { id }, include: defectInclude });
    if (!d) throw new NotFoundException('Defect report not found');
    const updated = await this.prisma.defectReport.update({ where: { id }, data: { status }, include: defectInclude });
    if (d.equipmentId && d.kind === 'DEFECTIVE_MACHINE') {
      const eq = status === 'RESOLVED' ? 'AVAILABLE' : status === 'IN_REPAIR' ? 'IN_REPAIR' : 'DEFECTIVE';
      await this.prisma.equipment.update({ where: { id: d.equipmentId }, data: { status: eq } });
    }
    await this.audit.log({ actorId: user.id, entity: 'DefectReport', entityId: id, action: 'STATUS_CHANGED', before: { status: d.status }, after: { status } });
    await this.notifier.notify([d.reportedById], {
      kind: 'DEFECT_STATUS',
      title: `Problem "${d.itemName ?? 'equipment'}" is now ${status.toLowerCase().replace('_', ' ')}`,
      body: d.description,
      link: '/app/requests',
    });
    return this.dto(updated);
  }
}
