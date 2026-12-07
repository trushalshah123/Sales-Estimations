import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { z } from 'zod';
import type { Prisma } from '../generated/prisma/client.js';
import { assertTeamAccess, isField, teamIdOf, type AuthUser } from '../core/auth.js';
import { ERP_GATEWAY, type ErpGateway } from '../core/integrations/index.js';
import { PrismaService } from '../core/prisma.service.js';
import { AuditService, Notifier } from '../core/services.js';
import { dayRange, num, today, toDateOnly, ymd } from '../core/util.js';
import { ref, teamRef } from './mappers.js';

export const entryPatchSchema = z.object({
  status: z.enum(['AVAILABLE', 'MISSING', 'PENDING']),
  note: z.string().trim().max(500).optional(),
});

const checklistInclude = {
  team: true,
  confirmedBy: { select: { id: true, name: true } },
  entries: { include: { job: { include: { project: { select: { name: true } } } } }, orderBy: { id: 'asc' } },
} satisfies Prisma.ChecklistInclude;
type ChecklistRow = Prisma.ChecklistGetPayload<{ include: typeof checklistInclude }>;
type EntryRow = ChecklistRow['entries'][number];

@Injectable()
export class ChecklistsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifier: Notifier,
    @Inject(ERP_GATEWAY) private readonly erp: ErpGateway,
  ) {}

  private entryDto(e: EntryRow) {
    return {
      id: e.id,
      category: e.category,
      name: e.name,
      quantity: num(e.quantity),
      unit: e.unit,
      status: e.status,
      note: e.note,
      job: e.job ? { id: e.job.id, projectName: e.job.project.name } : null,
    };
  }

  private dto(c: ChecklistRow) {
    return {
      id: c.id,
      date: ymd(c.date),
      status: c.status,
      team: teamRef(c.team),
      confirmedBy: c.confirmedBy ? ref(c.confirmedBy) : null,
      confirmedAt: c.confirmedAt ? c.confirmedAt.toISOString() : null,
      entries: c.entries.map((e) => this.entryDto(e)),
    };
  }

  /** Find or generate the checklist of a team for a day. */
  async ensure(teamId: string, date: Date): Promise<ChecklistRow> {
    const existing = await this.prisma.checklist.findUnique({ where: { teamId_date: { teamId, date } }, include: checklistInclude });
    if (existing) return existing;

    const jobs = await this.prisma.job.findMany({
      where: { teamId, date },
      orderBy: { startTime: 'asc' },
      select: { id: true, projectId: true },
    });
    const firstJobByProject = new Map<string, string>();
    for (const j of jobs) if (!firstJobByProject.has(j.projectId)) firstJobByProject.set(j.projectId, j.id);
    const templates = firstJobByProject.size
      ? await this.prisma.checklistTemplateItem.findMany({
          where: { projectId: { in: [...firstJobByProject.keys()] } },
          orderBy: [{ category: 'asc' }, { name: 'asc' }],
        })
      : [];

    try {
      await this.prisma.checklist.create({
        data: {
          teamId,
          date,
          entries: {
            create: templates.map((t) => ({
              jobId: firstJobByProject.get(t.projectId)!,
              category: t.category,
              name: t.name,
              quantity: t.quantity,
              unit: t.unit,
            })),
          },
        },
      });
    } catch (e) {
      if ((e as { code?: string }).code !== 'P2002') throw e; // created concurrently
    }
    return this.prisma.checklist.findUniqueOrThrow({ where: { teamId_date: { teamId, date } }, include: checklistInclude });
  }

  async forToday(user: AuthUser, teamId?: string) {
    const id = isField(user) ? teamIdOf(user)! : teamId;
    if (!id) throw new BadRequestException('Please select a team (teamId)');
    const team = await this.prisma.team.findUnique({ where: { id }, select: { id: true } });
    if (!team) throw new NotFoundException('Team not found');
    return this.dto(await this.ensure(id, today()));
  }

  async listAll(date?: string) {
    if (date && !/^\d{4}-\d{2}-\d{2}/.test(date)) throw new BadRequestException('Date must be in the format YYYY-MM-DD');
    const day = date ? toDateOnly(date) : today();
    const teams = await this.prisma.team.findMany({ orderBy: { code: 'asc' }, select: { id: true } });
    const out = [];
    for (const t of teams) out.push(this.dto(await this.ensure(t.id, day)));
    return out;
  }

  async setEntry(user: AuthUser, entryId: string, body: z.infer<typeof entryPatchSchema>) {
    const entry = await this.prisma.checklistEntry.findUnique({
      where: { id: entryId },
      include: { checklist: { include: { team: true } }, job: true },
    });
    if (!entry) throw new NotFoundException('Checklist entry not found');
    assertTeamAccess(user, entry.checklist.teamId);
    if (entry.checklist.status === 'CONFIRMED') throw new BadRequestException('The checklist is already confirmed');

    const updated = await this.prisma.checklistEntry.update({
      where: { id: entryId },
      data: { status: body.status, ...(body.note !== undefined ? { note: body.note || null } : {}) },
      include: { job: { include: { project: { select: { name: true } } } } },
    });
    await this.audit.log({
      actorId: user.id,
      entity: 'ChecklistEntry',
      entityId: entryId,
      action: 'SET_STATUS',
      before: { status: entry.status, note: entry.note },
      after: { status: updated.status, note: updated.note },
    });
    if (body.status === 'MISSING' && entry.status !== 'MISSING') await this.reportMissing(user, entry);
    return this.entryDto(updated);
  }

  /** One office task per missing entry (idempotent on title + day). */
  private async reportMissing(
    user: AuthUser,
    entry: { name: string; quantity: unknown; unit: string; note: string | null; job: { projectId: string } | null; checklist: { date: Date; team: { name: string } } },
  ) {
    const title = `Missing: ${entry.name} (${entry.checklist.team.name})`;
    const projectId = entry.job?.projectId ?? null;
    const dup = await this.prisma.task.findFirst({
      where: { type: 'MISSING_ITEM', title, projectId, createdAt: dayRange(entry.checklist.date) },
      select: { id: true },
    });
    if (dup) return;
    const project = projectId ? await this.prisma.project.findUnique({ where: { id: projectId }, select: { name: true, erpNumber: true } }) : null;
    const description =
      `${entry.checklist.team.name} reports ${num(entry.quantity)} ${entry.unit} of "${entry.name}" missing from the loading checklist` +
      `${project ? ` for ${project.name}` : ''}.${entry.note ? ` Note: ${entry.note}` : ''}`;
    const { erpRef } = await this.erp.createTask({ type: 'MISSING_ITEM', title, projectErpNumber: project?.erpNumber });
    const task = await this.prisma.task.create({
      data: { type: 'MISSING_ITEM', title, description, projectId, createdById: user.id, assigneeRole: 'OFFICE_STAFF', erpRef },
    });
    await this.audit.log({ actorId: user.id, entity: 'Task', entityId: task.id, action: 'CREATE_FROM_CHECKLIST', after: { title, erpRef } });
    const n = { kind: 'MISSING_ITEM', title, body: description, urgent: true };
    await this.notifier.notifyRole('OFFICE_STAFF', { ...n, link: '/office/requests' });
    await this.notifier.notifyRole('OPERATIONAL_MANAGER', { ...n, link: '/manager' });
  }

  async confirm(user: AuthUser, id: string) {
    const c = await this.prisma.checklist.findUnique({ where: { id }, include: { entries: { select: { status: true } }, team: true } });
    if (!c) throw new NotFoundException('Checklist not found');
    assertTeamAccess(user, c.teamId);
    if (c.status === 'CONFIRMED') return this.dto(await this.prisma.checklist.findUniqueOrThrow({ where: { id }, include: checklistInclude }));
    const pending = c.entries.filter((e) => e.status === 'PENDING').length;
    if (pending) throw new BadRequestException(`${pending} checklist entr${pending === 1 ? 'y is' : 'ies are'} still pending. Mark each as available or missing first.`);
    const updated = await this.prisma.checklist.update({
      where: { id },
      data: { status: 'CONFIRMED', confirmedById: user.id, confirmedAt: new Date() },
      include: checklistInclude,
    });
    await this.audit.log({ actorId: user.id, entity: 'Checklist', entityId: id, action: 'CONFIRM', before: { status: 'OPEN' }, after: { status: 'CONFIRMED' } });
    const missing = c.entries.filter((e) => e.status === 'MISSING').length;
    await this.notifier.notifyTeam(
      c.teamId,
      {
        kind: 'CHECKLIST_CONFIRMED',
        title: 'Loading checklist confirmed',
        body: `${user.name} confirmed the loading checklist for ${c.team.name}${missing ? ` (${missing} missing)` : ''}.`,
        link: '/app',
      },
      user.id,
    );
    return this.dto(updated);
  }
}
