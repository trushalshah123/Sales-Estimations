import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { z } from 'zod';
import type { Prisma } from '../generated/prisma/client.js';
import { EquipmentStatus, TaskStatus, TaskType } from '../generated/prisma/enums.js';
import type { AuthUser } from '../core/auth.js';
import { PrismaService } from '../core/prisma.service.js';
import { AuditService } from '../core/services.js';
import { addDays, num, today, ymd } from '../core/util.js';
import { equipmentBrief, materialDto, ref, teamRef } from './mappers.js';

export const taskPatchSchema = z.object({ status: z.enum(TaskStatus) });
export const equipmentPatchSchema = z.object({ status: z.enum(EquipmentStatus) });

const taskInclude = {
  project: { select: { id: true, name: true, erpNumber: true } },
  createdBy: { select: { id: true, name: true } },
} satisfies Prisma.TaskInclude;
type TaskRow = Prisma.TaskGetPayload<{ include: typeof taskInclude }>;

@Injectable()
export class ResourcesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  // ───────────── tasks
  private taskDto(t: TaskRow) {
    return {
      id: t.id,
      type: t.type,
      title: t.title,
      description: t.description,
      status: t.status,
      erpRef: t.erpRef,
      assigneeRole: t.assigneeRole,
      createdAt: t.createdAt.toISOString(),
      project: t.project ? { id: t.project.id, name: t.project.name, erpNumber: t.project.erpNumber } : null,
      createdBy: t.createdBy ? ref(t.createdBy) : null,
    };
  }

  async listTasks(status?: string, type?: string) {
    const where: Prisma.TaskWhereInput = {};
    if (status) {
      if (!z.enum(TaskStatus).safeParse(status).success) throw new BadRequestException('Unknown task status');
      where.status = status as TaskStatus;
    }
    if (type) {
      if (!z.enum(TaskType).safeParse(type).success) throw new BadRequestException('Unknown task type');
      where.type = type as TaskType;
    }
    const rows = await this.prisma.task.findMany({ where, include: taskInclude, orderBy: { createdAt: 'desc' } });
    return rows.map((t) => this.taskDto(t));
  }

  async updateTask(user: AuthUser, id: string, status: TaskStatus) {
    const before = await this.prisma.task.findUnique({ where: { id } });
    if (!before) throw new NotFoundException('Task not found');
    const row = await this.prisma.task.update({ where: { id }, data: { status }, include: taskInclude });
    await this.audit.log({ actorId: user.id, entity: 'Task', entityId: id, action: 'STATUS_CHANGE', before: { status: before.status }, after: { status } });
    return this.taskDto(row);
  }

  // ───────────── materials & equipment
  async materials() {
    const rows = await this.prisma.material.findMany({ orderBy: { name: 'asc' } });
    return rows.map(materialDto);
  }

  private equipmentDto(e: Prisma.EquipmentGetPayload<{ include: { team: true; _count: { select: { defects: true } } } }>, openDefects: number) {
    return {
      id: e.id,
      erpId: e.erpId,
      name: e.name,
      kind: e.kind,
      serial: e.serial,
      status: e.status,
      team: e.team ? teamRef(e.team) : null,
      openDefects,
    };
  }

  private async openDefects(ids: string[]) {
    const groups = await this.prisma.defectReport.groupBy({
      by: ['equipmentId'],
      where: { equipmentId: { in: ids }, status: { not: 'RESOLVED' } },
      _count: { _all: true },
    });
    return new Map(groups.map((g) => [g.equipmentId, g._count._all]));
  }

  async equipment() {
    const rows = await this.prisma.equipment.findMany({ include: { team: true, _count: { select: { defects: true } } }, orderBy: [{ kind: 'asc' }, { name: 'asc' }] });
    const open = await this.openDefects(rows.map((r) => r.id));
    return rows.map((e) => this.equipmentDto(e, open.get(e.id) ?? 0));
  }

  async updateEquipment(user: AuthUser, id: string, status: EquipmentStatus) {
    const before = await this.prisma.equipment.findUnique({ where: { id } });
    if (!before) throw new NotFoundException('Equipment not found');
    const row = await this.prisma.equipment.update({ where: { id }, data: { status }, include: { team: true, _count: { select: { defects: true } } } });
    await this.audit.log({ actorId: user.id, entity: 'Equipment', entityId: id, action: 'STATUS_CHANGE', before: { status: before.status }, after: { status } });
    const open = await this.openDefects([id]);
    return this.equipmentDto(row, open.get(id) ?? 0);
  }

  // ───────────── planning
  async upcoming() {
    const from = today();
    const to = addDays(from, 14);
    const jobs = await this.prisma.job.findMany({
      where: { date: { gte: from, lte: to }, status: { not: 'DONE' } },
      include: { team: true },
      orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
    });
    const byProject = new Map<string, { nextJobDate: Date; teams: Map<string, (typeof jobs)[number]['team']> }>();
    for (const j of jobs) {
      const e = byProject.get(j.projectId) ?? { nextJobDate: j.date, teams: new Map() };
      e.teams.set(j.teamId, j.team);
      byProject.set(j.projectId, e);
    }
    if (!byProject.size) return [];
    const projects = await this.prisma.project.findMany({
      where: { id: { in: [...byProject.keys()] } },
      include: {
        materialNeeds: { include: { material: true } },
        equipmentNeeds: { include: { equipment: true }, orderBy: { date: 'asc' } },
      },
    });
    return projects
      .map((p) => {
        const info = byProject.get(p.id)!;
        return {
          project: { id: p.id, name: p.name, erpNumber: p.erpNumber, startDate: ymd(p.startDate) },
          nextJobDate: ymd(info.nextJobDate),
          teams: [...info.teams.values()].map(teamRef),
          materialNeeds: p.materialNeeds.map((n) => ({
            id: n.id,
            material: materialDto(n.material),
            plannedQty: num(n.plannedQty),
            shortage: num(n.plannedQty) > num(n.material.stockQty),
          })),
          equipmentNeeds: p.equipmentNeeds.map((n) => ({
            id: n.id,
            equipment: equipmentBrief(n.equipment),
            date: ymd(n.date),
            available: n.equipment.status === 'AVAILABLE' || n.equipment.status === 'IN_USE',
          })),
        };
      })
      .sort((a, b) => a.nextJobDate.localeCompare(b.nextJobDate) || a.project.name.localeCompare(b.project.name));
  }
}
