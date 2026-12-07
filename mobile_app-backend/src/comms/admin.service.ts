import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { z } from 'zod';
import type { AuthUser } from '../core/auth.js';
import { PrismaService } from '../core/prisma.service.js';
import { AuditService } from '../core/services.js';
import { ERP_GATEWAY, type ErpGateway } from '../core/integrations/index.js';
import { aiSettingsSchema, loadAiSettings, monthUsage } from './ai-settings.js';

export const patchUserSchema = z.object({
  language: z.enum(['EN', 'DE', 'RU']).optional(),
  locationConsent: z.boolean().optional(),
  active: z.boolean().optional(),
});
export const orgSettingsSchema = z.object({ locationTracking: z.boolean() });

const teamRef = { select: { id: true, name: true, code: true, color: true } } as const;

const SYSTEMS = [
  { system: 'GRUENERP', label: 'GrünERP' },
  { system: 'OPENAI', label: 'GrünERP OpenAI integration' },
  { system: 'PUSH', label: 'Push notifications' },
  { system: 'EMAIL', label: 'Email' },
];

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    @Inject(ERP_GATEWAY) private readonly erp: ErpGateway,
  ) {}

  private userDto(u: {
    id: string;
    erpId: string;
    name: string;
    email: string;
    role: string;
    language: string;
    phone: string | null;
    active: boolean;
    locationConsent: boolean;
    team: { id: string; name: string; code: string; color: string } | null;
  }) {
    return {
      id: u.id,
      erpId: u.erpId,
      name: u.name,
      email: u.email,
      role: u.role,
      language: u.language,
      phone: u.phone,
      active: u.active,
      locationConsent: u.locationConsent,
      team: u.team ? { id: u.team.id, name: u.team.name, code: u.team.code, color: u.team.color } : null,
    };
  }

  async users() {
    const rows = await this.prisma.user.findMany({ include: { team: teamRef }, orderBy: [{ role: 'asc' }, { name: 'asc' }] });
    return rows.map((u) => this.userDto(u));
  }

  async patchUser(actor: AuthUser, id: string, input: z.infer<typeof patchUserSchema>) {
    const before = await this.prisma.user.findUnique({ where: { id } });
    if (!before) throw new NotFoundException('User not found');
    if (id === actor.id && input.active === false) throw new BadRequestException('You cannot deactivate your own account');
    const data = {
      ...(input.language !== undefined ? { language: input.language } : {}),
      ...(input.locationConsent !== undefined ? { locationConsent: input.locationConsent } : {}),
      ...(input.active !== undefined ? { active: input.active } : {}),
    };
    const updated = await this.prisma.user.update({ where: { id }, data, include: { team: teamRef } });
    await this.audit.log({
      actorId: actor.id,
      entity: 'User',
      entityId: id,
      action: 'UPDATE',
      before: { language: before.language, locationConsent: before.locationConsent, active: before.active },
      after: { language: updated.language, locationConsent: updated.locationConsent, active: updated.active },
    });
    return this.userDto(updated);
  }

  async teams() {
    const teams = await this.prisma.team.findMany({
      orderBy: { code: 'asc' },
      include: { leader: { select: { id: true, name: true } }, vehicles: true, _count: { select: { members: true, equipment: true } } },
    });
    return teams.map((t) => ({
      id: t.id,
      erpId: t.erpId,
      name: t.name,
      code: t.code,
      color: t.color,
      leader: t.leader ? { id: t.leader.id, name: t.leader.name } : null,
      memberCount: t._count.members,
      vehicles: t.vehicles.map((v) => ({ id: v.id, plate: v.plate, name: v.name })),
      equipmentCount: t._count.equipment,
    }));
  }

  // ───────────── AI
  async aiSettings() {
    const [s, usage] = await Promise.all([loadAiSettings(this.prisma), monthUsage(this.prisma)]);
    return { monthlyBudgetEur: s.monthlyBudgetEur, allowedActions: s.allowedActions, model: s.model, ...usage };
  }

  async putAiSettings(actor: AuthUser, input: z.infer<typeof aiSettingsSchema>) {
    const before = await loadAiSettings(this.prisma);
    const value = { ...before, monthlyBudgetEur: input.monthlyBudgetEur, allowedActions: input.allowedActions };
    await this.prisma.setting.upsert({ where: { key: 'ai' }, create: { key: 'ai', value }, update: { value } });
    await this.audit.log({ actorId: actor.id, entity: 'Setting', entityId: 'ai', action: 'UPDATE', before, after: value });
    return this.aiSettings();
  }

  async aiInteractions() {
    const rows = await this.prisma.aiInteraction.findMany({ orderBy: { createdAt: 'desc' }, take: 100, include: { user: { select: { id: true, name: true } } } });
    return rows.map((r) => ({
      id: r.id,
      user: { id: r.user.id, name: r.user.name },
      input: r.input,
      inputMode: r.inputMode,
      intent: r.intent,
      response: r.response,
      actionStatus: r.actionStatus,
      action: r.action,
      costCents: r.costCents,
      createdAt: r.createdAt,
    }));
  }

  // ───────────── audit
  async auditLog(entity?: string, source?: string) {
    const src = source === 'USER' || source === 'AI' || source === 'SYSTEM' ? source : undefined;
    const rows = await this.prisma.auditLog.findMany({
      where: { ...(entity ? { entity } : {}), ...(src ? { source: src } : {}) },
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: { actor: { select: { id: true, name: true, role: true } } },
    });
    return rows.map((a) => ({
      id: a.id,
      entity: a.entity,
      entityId: a.entityId,
      action: a.action,
      before: a.before,
      after: a.after,
      source: a.source,
      createdAt: a.createdAt,
      actor: a.actor ? { id: a.actor.id, name: a.actor.name, role: a.actor.role } : null,
    }));
  }

  // ───────────── integrations & settings
  private async orgSettings() {
    const row = await this.prisma.setting.findUnique({ where: { key: 'org' } });
    const v = (row?.value ?? {}) as { locationTracking?: boolean };
    return { locationTracking: v.locationTracking ?? true };
  }

  async integrations() {
    const [latest, logs, settings] = await Promise.all([
      Promise.all(SYSTEMS.map((s) => this.prisma.integrationLog.findFirst({ where: { system: s.system }, orderBy: { createdAt: 'desc' }, select: { createdAt: true } }))),
      this.prisma.integrationLog.findMany({ orderBy: { createdAt: 'desc' }, take: 50 }),
      this.orgSettings(),
    ]);
    return {
      systems: SYSTEMS.map((s, i) => ({ system: s.system, label: s.label, status: 'MOCK_CONNECTED' as const, lastActivityAt: latest[i]?.createdAt ?? null })),
      logs: logs.map((l) => ({ id: l.id, system: l.system, operation: l.operation, reference: l.reference, status: l.status, createdAt: l.createdAt, payload: l.payload })),
      settings,
    };
  }

  async sync(actor: AuthUser) {
    const r = await this.erp.syncMasterData();
    const syncedAt = new Date().toISOString();
    await this.audit.log({ actorId: actor.id, entity: 'Integration', entityId: 'GRUENERP', action: 'SYNC', after: { ...r, syncedAt }, source: 'USER' });
    return { ...r, syncedAt };
  }

  async putSettings(actor: AuthUser, input: z.infer<typeof orgSettingsSchema>) {
    const before = await this.orgSettings();
    const row = await this.prisma.setting.findUnique({ where: { key: 'org' } });
    const value = { ...((row?.value ?? {}) as object), locationTracking: input.locationTracking };
    await this.prisma.setting.upsert({ where: { key: 'org' }, create: { key: 'org', value }, update: { value } });
    await this.audit.log({ actorId: actor.id, entity: 'Setting', entityId: 'org', action: 'UPDATE', before, after: { locationTracking: input.locationTracking } });
    return { locationTracking: input.locationTracking };
  }
}
