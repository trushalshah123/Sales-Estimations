import { z } from 'zod';
import type { PrismaService } from '../core/prisma.service.js';

export const ACTION_TYPES = ['MATERIAL_REQUEST', 'OFFICE_TASK', 'WORK_REPORT_DRAFT', 'CHANGE_ORDER', 'DEFECT_REPORT'] as const;
export type ActionType = (typeof ACTION_TYPES)[number];

export type AiSettings = { monthlyBudgetEur: number; allowedActions: string[]; model: string };

export const aiSettingsSchema = z.object({
  monthlyBudgetEur: z.number().min(0).max(100000),
  allowedActions: z.array(z.enum(ACTION_TYPES)),
});

export const DEFAULT_AI: AiSettings = { monthlyBudgetEur: 50, allowedActions: [...ACTION_TYPES], model: 'gruenerp-openai-mock' };

export async function loadAiSettings(prisma: PrismaService): Promise<AiSettings> {
  const row = await prisma.setting.findUnique({ where: { key: 'ai' } });
  const v = (row?.value ?? {}) as Partial<AiSettings>;
  return {
    monthlyBudgetEur: typeof v.monthlyBudgetEur === 'number' ? v.monthlyBudgetEur : DEFAULT_AI.monthlyBudgetEur,
    allowedActions: Array.isArray(v.allowedActions) ? v.allowedActions : DEFAULT_AI.allowedActions,
    model: typeof v.model === 'string' ? v.model : DEFAULT_AI.model,
  };
}

export async function monthUsage(prisma: PrismaService) {
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth(), 1);
  const agg = await prisma.aiInteraction.aggregate({ where: { createdAt: { gte: from } }, _sum: { costCents: true }, _count: { _all: true } });
  return { monthSpendCents: agg._sum.costCents ?? 0, monthInteractions: agg._count._all };
}
