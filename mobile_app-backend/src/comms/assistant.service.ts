import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { z } from 'zod';
import { teamIdOf, type AuthUser } from '../core/auth.js';
import { PrismaService } from '../core/prisma.service.js';
import { AuditService, NumberService, Notifier } from '../core/services.js';
import { num, today, addDays, ymd, dayRange, minutesBetween, round2 } from '../core/util.js';
import {
  AI_PROVIDER,
  ERP_GATEWAY,
  SPEECH_TO_TEXT,
  TRANSLATOR,
  type AiProvider,
  type ErpGateway,
  type Lang,
  type SpeechToText,
  type Translator,
} from '../core/integrations/index.js';
import type { Prisma } from '../generated/prisma/client.js';
import { loadAiSettings, monthUsage, type ActionType } from './ai-settings.js';

export const askSchema = z.object({ text: z.string().trim().min(1).max(2000), mode: z.enum(['TEXT', 'VOICE']).default('TEXT') });
export const transcribeSchema = z.object({ hint: z.string().max(2000).optional() });

type Card = { title: string; lines: string[]; link?: string };
type Action = { type: ActionType; summary: string; payload: Record<string, unknown> };
type Answer = { reply: string; cards?: Card[]; action?: Action };

const ACTION_BY_INTENT: Record<string, ActionType> = {
  REQUEST_MATERIAL: 'MATERIAL_REQUEST',
  TIME_INSUFFICIENT: 'OFFICE_TASK',
  WORK_REPORT_FROM_VOICE: 'WORK_REPORT_DRAFT',
  PREPARE_ADDITIONAL_WORK: 'CHANGE_ORDER',
  MACHINE_PROBLEM: 'DEFECT_REPORT',
};

const jobInclude = {
  project: true,
  positions: { include: { servicePosition: true } },
} satisfies Prisma.JobInclude;
type JobRow = Prisma.JobGetPayload<{ include: typeof jobInclude }>;

const fmtQty = (n: unknown, unit: string) => `${round2(num(n))} ${unit}`;

@Injectable()
export class AssistantService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifier: Notifier,
    private readonly numbers: NumberService,
    @Inject(AI_PROVIDER) private readonly ai: AiProvider,
    @Inject(SPEECH_TO_TEXT) private readonly stt: SpeechToText,
    @Inject(TRANSLATOR) private readonly translator: Translator,
    @Inject(ERP_GATEWAY) private readonly erp: ErpGateway,
  ) {}

  // ───────────── ask
  async ask(user: AuthUser, input: z.infer<typeof askSchema>) {
    const teamId = teamIdOf(user)!;
    const settings = await loadAiSettings(this.prisma);
    const usage = await monthUsage(this.prisma);

    let intent = 'UNKNOWN';
    let tokens = 0;
    let answer: Answer;

    if (usage.monthSpendCents >= Math.round(settings.monthlyBudgetEur * 100)) {
      answer = { reply: 'The AI budget for this month is used up. Please contact your administrator or office.' };
    } else {
      const c = await this.ai.classify(input.text);
      intent = c.intent;
      tokens = c.tokens;
      const actionType = ACTION_BY_INTENT[intent];
      if (actionType && !settings.allowedActions.includes(actionType)) {
        answer = { reply: 'This action is disabled by the administrator. Please contact the office instead.' };
      } else {
        answer = await this.answer(user, teamId, intent, c.slots, input.text);
      }
    }

    const costCents = tokens ? Math.max(1, Math.ceil((tokens / 1000) * 0.6)) : 0;
    const row = await this.prisma.aiInteraction.create({
      data: {
        userId: user.id,
        input: input.text,
        inputMode: input.mode,
        intent,
        response: answer.reply,
        action: answer.action ? (JSON.parse(JSON.stringify(answer.action)) as object) : undefined,
        actionStatus: answer.action ? 'PROPOSED' : 'NONE',
        tokens,
        costCents,
      },
    });
    return { interactionId: row.id, intent, reply: answer.reply, cards: answer.cards, action: answer.action };
  }

  async transcribe(user: AuthUser, hint?: string) {
    return this.stt.transcribe({ hint: hint?.trim() || 'What is my next assignment?', userName: user.name });
  }

  async history(user: AuthUser) {
    const rows = await this.prisma.aiInteraction.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'desc' }, take: 20 });
    return rows.map((r) => ({
      id: r.id,
      input: r.input,
      inputMode: r.inputMode,
      reply: r.response,
      intent: r.intent,
      actionStatus: r.actionStatus,
      createdAt: r.createdAt,
    }));
  }

  // ───────────── data helpers (database only)
  private jobs(teamId: string, date: Date): Promise<JobRow[]> {
    return this.prisma.job.findMany({
      where: { teamId, date },
      orderBy: { startTime: 'asc' },
      include: { project: true, positions: { include: { servicePosition: true } } },
    }) as Promise<JobRow[]>;
  }

  private currentJob(jobs: JobRow[], text = ''): JobRow | undefined {
    const lower = text.toLowerCase();
    return jobs.find((j) => lower.includes(j.project.name.toLowerCase())) ?? jobs.find((j) => j.status !== 'DONE') ?? jobs[0];
  }

  private async customerName(projectId: string) {
    const p = await this.prisma.project.findUnique({ where: { id: projectId }, select: { customer: { select: { name: true } } } });
    return p?.customer.name ?? '';
  }

  private jobCard(j: JobRow, customer: string): Card {
    return {
      title: j.project.name,
      lines: [
        `${ymd(j.date)} at ${j.startTime} (${round2(num(j.plannedHours))} h planned)`,
        `${j.project.address}, ${j.project.city}`,
        ...(customer ? [`Customer: ${customer}`] : []),
        ...j.positions.map((p) => `${p.servicePosition.posNo} ${p.servicePosition.title}: ${fmtQty(p.plannedQty, p.servicePosition.unit)}`),
      ],
      link: `/app/jobs/${j.id}`,
    };
  }

  /** Items of today's checklist; derived from project templates when none exists (nothing is generated or stored). */
  private async checklistItems(teamId: string, jobs: JobRow[]) {
    const checklist = await this.prisma.checklist.findUnique({ where: { teamId_date: { teamId, date: today() } }, include: { entries: true } });
    if (checklist?.entries.length) {
      return checklist.entries.map((e) => ({ category: e.category, name: e.name, quantity: num(e.quantity), unit: e.unit, status: e.status as string }));
    }
    const items = await this.prisma.checklistTemplateItem.findMany({ where: { projectId: { in: jobs.map((j) => j.projectId) } } });
    return items.map((e) => ({ category: e.category, name: e.name, quantity: num(e.quantity), unit: e.unit, status: 'PENDING' }));
  }

  private async answer(user: AuthUser, teamId: string, intent: string, slots: Record<string, string>, text: string): Promise<Answer> {
    const todayDate = today();
    const todayJobs = await this.jobs(teamId, todayDate);
    const noJob: Answer = {
      reply: 'I could not find an assignment for your team today. Please tell me which project you mean, or check with the office.',
    };

    switch (intent) {
      case 'NEXT_ASSIGNMENT': {
        let job = todayJobs.find((j) => j.status !== 'DONE');
        let when = 'today';
        if (!job) {
          job = (await this.jobs(teamId, addDays(todayDate, 1)))[0];
          when = 'tomorrow';
        }
        if (!job) return { reply: 'There is no further assignment planned for your team today or tomorrow.' };
        return {
          reply: `Your next assignment is ${job.project.name} ${when} at ${job.startTime}.`,
          cards: [this.jobCard(job, await this.customerName(job.projectId))],
        };
      }
      case 'TOOLS_TODAY': {
        if (!todayJobs.length) return noJob;
        const items = (await this.checklistItems(teamId, todayJobs)).filter((i) => ['TOOL', 'MACHINERY', 'PPE'].includes(i.category));
        if (!items.length) return { reply: 'There are no tools, machinery or protective equipment on today\'s loading checklist.' };
        const lines = items.map((i) => `${i.name}: ${fmtQty(i.quantity, i.unit)} (${i.category.toLowerCase()})`);
        return { reply: `You need ${items.length} items today (tools, machinery and PPE).`, cards: [{ title: 'Loading checklist: tools today', lines, link: '/app/checklist' }] };
      }
      case 'MATERIALS_FOR_PROJECT': {
        const job = this.currentJob(todayJobs, text);
        if (!job) return noJob;
        const [reqs, items] = await Promise.all([
          this.prisma.projectMaterialRequirement.findMany({ where: { projectId: job.projectId }, include: { material: true } }),
          this.checklistItems(teamId, todayJobs),
        ]);
        const lines = [
          ...reqs.map((r) => `${r.material.name}: ${fmtQty(r.plannedQty, r.material.unit)}`),
          ...items.filter((i) => i.category === 'MATERIAL').map((i) => `${i.name}: ${fmtQty(i.quantity, i.unit)} (loading checklist)`),
        ];
        if (!lines.length) return { reply: `No materials are recorded for ${job.project.name}.` };
        return { reply: `These materials are planned for ${job.project.name}.`, cards: [{ title: `Materials: ${job.project.name}`, lines, link: `/app/jobs/${job.id}` }] };
      }
      case 'TRANSLATE': {
        const lang = (['EN', 'DE', 'RU'].includes(slots.language) ? slots.language : 'RU') as Lang;
        let source = slots.quoted?.trim();
        if (!source) {
          const colon = text.indexOf(':');
          if (colon >= 0) source = text.slice(colon + 1).trim();
          else
            source = text
              .replace(/^.*?translate/i, '')
              .replace(/\s+(in)?to\s+(russian|german|english)\s*$/i, '')
              .replace(/\s+into\s+(russian|german|english)\b/i, '')
              .trim();
        }
        if (!source) return { reply: 'Which text should I translate? Please write it after a colon, for example: Translate into Russian: "Please open the gate".' };
        const out = await this.translator.translate(source, lang);
        return { reply: out.text, cards: [{ title: `Translation (${lang})`, lines: [source, out.text] }] };
      }
      case 'CONSTRUCTION_INSTRUCTIONS':
      case 'SHOW_DRAWINGS': {
        const job = this.currentJob(todayJobs, text);
        if (!job) return noJob;
        const drawings = await this.prisma.attachment.findMany({
          where: { kind: 'DRAWING', OR: [{ projectId: job.projectId }, { jobId: job.id }] },
          orderBy: { createdAt: 'desc' },
        });
        const cards: Card[] = [];
        if (intent === 'CONSTRUCTION_INSTRUCTIONS') {
          cards.push({
            title: `Special instructions: ${job.project.name}`,
            lines: [job.specialInstructions || 'No special instructions recorded.', ...(job.customerRequirements ? [`Customer requirements: ${job.customerRequirements}`] : [])],
            link: `/app/jobs/${job.id}`,
          });
        }
        for (const d of drawings) cards.push({ title: d.name, lines: [`Drawing (${d.mime})`], link: d.url });
        if (intent === 'SHOW_DRAWINGS' && !drawings.length) return { reply: `No drawings are stored for ${job.project.name}.` };
        return {
          reply: intent === 'SHOW_DRAWINGS' ? `Here are ${drawings.length} drawing(s) for ${job.project.name}.` : `Here are the instructions for ${job.project.name}${drawings.length ? ' and its drawings' : ''}.`,
          cards,
        };
      }
      case 'UNFINISHED_TASKS': {
        const jobsAll = await this.prisma.job.findMany({ where: { teamId }, select: { projectId: true } });
        const projectIds = [...new Set(jobsAll.map((j) => j.projectId))];
        const [issues, reports] = await Promise.all([
          this.prisma.projectIssue.findMany({ where: { projectId: { in: projectIds }, status: 'OPEN' }, include: { project: true }, orderBy: { createdAt: 'desc' }, take: 10 }),
          this.prisma.workReport.findMany({ where: { teamId, incompleteWork: { not: null } }, orderBy: { date: 'desc' }, take: 3, include: { project: true } }),
        ]);
        const cards: Card[] = [];
        if (issues.length) cards.push({ title: 'Open issues', lines: issues.map((i) => `${i.project.name}: ${i.description}`) });
        const incomplete = reports.filter((r) => r.incompleteWork?.trim());
        if (incomplete.length) cards.push({ title: 'Incomplete work from recent work reports', lines: incomplete.map((r) => `${r.project.name} (${ymd(r.date)}): ${r.incompleteWork}`) });
        const remaining = todayJobs.flatMap((j) =>
          j.positions
            .map((p) => ({ j, p, left: num(p.servicePosition.plannedQty) - num(p.servicePosition.completedQty) }))
            .filter((x) => x.left > 0.001)
            .map((x) => `${x.j.project.name}: ${x.p.servicePosition.posNo} ${x.p.servicePosition.title}, ${fmtQty(x.left, x.p.servicePosition.unit)} remaining`),
        );
        if (remaining.length) cards.push({ title: 'Service positions with remaining quantity', lines: remaining });
        if (!cards.length) return { reply: 'There are no unfinished tasks recorded for your team.' };
        return { reply: 'These tasks are still unfinished.', cards };
      }
      case 'DOCUMENT_TODAY': {
        const entries = await this.prisma.timeEntry.findMany({ where: { userId: user.id, start: dayRange(todayDate) } });
        const byType = new Map<string, number>();
        for (const e of entries) byType.set(e.type, (byType.get(e.type) ?? 0) + minutesBetween(e.start, e.end));
        const reports = await this.prisma.workReport.findMany({ where: { teamId, date: todayDate }, include: { project: true } });
        const timeLines = [...byType.entries()].map(([t, m]) => `${t.replace('_', ' ').toLowerCase()}: ${round2(m / 60)} h`);
        const reportLines = todayJobs.map((j) => {
          const r = reports.find((x) => x.jobId === j.id);
          return `${j.project.name}: work report ${r ? r.status.toLowerCase() : 'not started'}`;
        });
        if (!timeLines.length && !reportLines.length) return { reply: 'Nothing is documented for today yet.' };
        return {
          reply: 'Here is what is documented for today.',
          cards: [
            { title: 'Time recorded today', lines: timeLines.length ? timeLines : ['No time entries yet.'], link: '/app/time' },
            ...(reportLines.length ? [{ title: 'Work reports', lines: reportLines }] : []),
          ],
        };
      }
      case 'REQUEST_MATERIAL': {
        const job = this.currentJob(todayJobs, text);
        if (!job) return { reply: 'Which project is the material for? I could not find an assignment for your team today. Please name the project.' };
        return {
          reply: `I prepared a material request for ${job.project.name}. Please confirm to send it to the office.`,
          action: { type: 'MATERIAL_REQUEST', summary: `Additional material request for ${job.project.name}: ${text}`, payload: { projectId: job.projectId, note: text } },
        };
      }
      case 'TIME_INSUFFICIENT': {
        const job = this.currentJob(todayJobs, text);
        return {
          reply: 'I prepared a task for the office: the planned time is not sufficient. Please confirm to send it.',
          action: {
            type: 'OFFICE_TASK',
            summary: `Office task${job ? ` for ${job.project.name}` : ''}: planned time insufficient`,
            payload: { projectId: job?.projectId ?? null, note: text },
          },
        };
      }
      case 'WORK_REPORT_FROM_VOICE': {
        const job = this.currentJob(todayJobs, text);
        if (!job) return { reply: 'For which job should I start the work report? I could not find an assignment for your team today.' };
        return {
          reply: `I can open the work report draft for ${job.project.name}. Please confirm. Hours and quantities are not filled in automatically.`,
          action: { type: 'WORK_REPORT_DRAFT', summary: `Work report draft for ${job.project.name}`, payload: { jobId: job.id } },
        };
      }
      case 'PREPARE_ADDITIONAL_WORK': {
        const job = this.currentJob(todayJobs, text);
        if (!job) return { reply: 'Which project is the additional work for? I could not find an assignment for your team today. Please name the project.' };
        return {
          reply: `I prepared a change-order request for ${job.project.name}. Please confirm to send it to the office.`,
          action: { type: 'CHANGE_ORDER', summary: `Change-order request for ${job.project.name}: ${text}`, payload: { projectId: job.projectId, jobId: job.id, description: text } },
        };
      }
      case 'MACHINE_PROBLEM': {
        const machines = await this.prisma.equipment.findMany({ where: { teamId, kind: 'MACHINE' } });
        const lower = text.toLowerCase();
        const hit = machines.find((m) => lower.includes(m.name.toLowerCase()));
        const payload: Record<string, unknown> = { description: text };
        if (hit) payload.equipmentId = hit.id;
        return {
          reply: hit ? `I prepared a defect report for ${hit.name}. Please confirm.` : 'I prepared a defect report. I could not match a machine of your team, so it is sent without a machine. Please confirm or name the machine.',
          action: { type: 'DEFECT_REPORT', summary: `Defect report${hit ? ` for ${hit.name}` : ''}: ${text}`, payload },
        };
      }
      default:
        return {
          reply:
            'I did not understand that. You can ask for your next assignment, today\'s tools, materials, instructions, drawings or unfinished tasks, or tell me about missing material, additional work or a machine problem. What do you need?',
        };
    }
  }

  // ───────────── actions
  private async proposed(user: AuthUser, id: string) {
    const row = await this.prisma.aiInteraction.findFirst({ where: { id, userId: user.id } });
    if (!row) throw new NotFoundException('Assistant request not found');
    if (row.actionStatus !== 'PROPOSED' || !row.action) throw new BadRequestException('There is no open action proposal for this request');
    return row;
  }

  async cancel(user: AuthUser, id: string) {
    await this.proposed(user, id);
    await this.prisma.aiInteraction.update({ where: { id }, data: { actionStatus: 'CANCELLED' } });
    return { ok: true };
  }

  private async officeTask(
    type: 'MATERIAL_REQUEST' | 'TIME_INSUFFICIENT' | 'DEFECT',
    title: string,
    description: string,
    projectId: string | null,
    userId: string,
    role: 'OFFICE_STAFF' | 'OPERATIONAL_MANAGER',
  ) {
    const project = projectId ? await this.prisma.project.findUnique({ where: { id: projectId }, select: { erpNumber: true } }) : null;
    const erp = await this.erp.createTask({ type, title, projectErpNumber: project?.erpNumber });
    return this.prisma.task.create({
      data: { type, title, description, projectId, createdById: userId, assigneeRole: role, erpRef: erp.erpRef },
    });
  }

  async confirm(user: AuthUser, id: string) {
    const row = await this.proposed(user, id);
    const teamId = teamIdOf(user)!;
    const action = row.action as unknown as Action;
    const p = action.payload;
    const str = (v: unknown) => (typeof v === 'string' && v ? v : undefined);

    let result: string;
    let link: string | undefined;
    let entity: string;
    let entityId: string;

    const requireProject = async (projectId: string | undefined) => {
      if (!projectId) throw new BadRequestException('The proposal has no project');
      const job = await this.prisma.job.findFirst({ where: { projectId, teamId }, select: { id: true } });
      if (!job) throw new BadRequestException('This project is not assigned to your team');
      return projectId;
    };

    switch (action.type) {
      case 'MATERIAL_REQUEST': {
        const projectId = await requireProject(str(p.projectId));
        const number = await this.numbers.next('MR');
        const note = str(p.note) ?? action.summary;
        const mr = await this.prisma.materialRequest.create({
          data: { number, projectId, requestedById: user.id, status: 'REQUESTED', isAdditional: true, note: `Assistant: ${note}` },
        });
        await this.officeTask('MATERIAL_REQUEST', `Material request ${number}`, note, projectId, user.id, 'OFFICE_STAFF');
        await this.notifier.notifyRole('OFFICE_STAFF', { kind: 'MATERIAL_REQUEST', title: `Material request ${number}`, body: `${user.name}: ${note}`, link: '/office/requests' });
        entity = 'MaterialRequest';
        entityId = mr.id;
        result = `Material request ${number} was sent to the office.`;
        break;
      }
      case 'OFFICE_TASK': {
        const projectId = str(p.projectId) ?? null;
        if (projectId) await requireProject(projectId);
        const note = str(p.note) ?? action.summary;
        const task = await this.officeTask('TIME_INSUFFICIENT', 'Planned time insufficient', `${user.name}: ${note}`, projectId, user.id, 'OFFICE_STAFF');
        await this.notifier.notifyRole('OFFICE_STAFF', { kind: 'TASK', title: 'Planned time insufficient', body: `${user.name}: ${note}`, link: '/office/requests' });
        entity = 'Task';
        entityId = task.id;
        result = 'The office was informed that the planned time is not sufficient.';
        break;
      }
      case 'WORK_REPORT_DRAFT': {
        const jobId = str(p.jobId);
        const job = jobId ? await this.prisma.job.findFirst({ where: { id: jobId, teamId }, select: { id: true } }) : null;
        if (!job) throw new BadRequestException('The job of this proposal is not available for your team');
        entity = 'Job';
        entityId = job.id;
        link = `/app/jobs/${job.id}/report`;
        result = 'Opening the work report. Please enter hours and quantities yourself.';
        break;
      }
      case 'CHANGE_ORDER': {
        const projectId = await requireProject(str(p.projectId));
        const jobId = str(p.jobId);
        const number = await this.numbers.next('CO');
        const aw = await this.prisma.additionalWork.create({
          data: {
            number,
            projectId,
            jobId: jobId ?? null,
            reportedById: user.id,
            category: 'CONSTRUCTION_SERVICE',
            description: str(p.description) ?? action.summary,
            status: 'REPORTED',
          },
        });
        await this.notifier.notifyRole('OFFICE_STAFF', { kind: 'CHANGE_ORDER', title: `Change-order request ${number}`, body: `${user.name}: ${aw.description}`, link: '/office/change-orders' });
        entity = 'AdditionalWork';
        entityId = aw.id;
        link = jobId ? `/app/jobs/${jobId}` : undefined;
        result = `Change-order request ${number} was sent to the office.`;
        break;
      }
      case 'DEFECT_REPORT': {
        const equipmentId = str(p.equipmentId);
        const equipment = equipmentId ? await this.prisma.equipment.findFirst({ where: { id: equipmentId, teamId } }) : null;
        const description = str(p.description) ?? action.summary;
        const defect = await this.prisma.defectReport.create({
          data: {
            kind: equipment ? 'DEFECTIVE_MACHINE' : 'DAMAGED_EQUIPMENT',
            equipmentId: equipment?.id,
            itemName: equipment?.name,
            description,
            reportedById: user.id,
            status: 'OPEN',
          },
        });
        if (equipment) await this.prisma.equipment.update({ where: { id: equipment.id }, data: { status: 'DEFECTIVE' } });
        const title = `Defect: ${equipment?.name ?? 'equipment'}`;
        await this.officeTask('DEFECT', title, `${user.name}: ${description}`, null, user.id, 'OPERATIONAL_MANAGER');
        await this.notifier.notifyRole('OPERATIONAL_MANAGER', { kind: 'DEFECT', title, body: `${user.name}: ${description}`, link: '/manager/equipment' });
        entity = 'DefectReport';
        entityId = defect.id;
        result = 'The defect was reported to the Operational Manager.';
        break;
      }
      default:
        throw new BadRequestException('Unknown action');
    }

    await this.prisma.aiInteraction.update({ where: { id }, data: { actionStatus: 'CONFIRMED' } });
    await this.audit.log({
      actorId: user.id,
      entity,
      entityId,
      action: `ASSISTANT_${action.type}`,
      after: { interactionId: id, payload: p },
      source: 'AI',
    });
    return { result, link };
  }
}
