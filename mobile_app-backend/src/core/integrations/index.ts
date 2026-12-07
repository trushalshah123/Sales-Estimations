/**
 * External systems behind clean interfaces. The POC binds every token to a mock;
 * production swaps the provider in CoreModule without touching feature modules.
 */
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service.js';

export const ERP_GATEWAY = Symbol('ERP_GATEWAY');
export const AI_PROVIDER = Symbol('AI_PROVIDER');
export const SPEECH_TO_TEXT = Symbol('SPEECH_TO_TEXT');
export const TRANSLATOR = Symbol('TRANSLATOR');
export const PUSH_PROVIDER = Symbol('PUSH_PROVIDER');

export type Lang = 'EN' | 'DE' | 'RU';

/** GrünERP write-back + master-data sync. */
export interface ErpGateway {
  transferWorkReport(input: { number: string; projectErpNumber: string; payload: unknown }): Promise<{ erpRef: string }>;
  createPurchaseRequest(input: { number: string; projectErpNumber: string; items: { erpNo: string; quantity: number }[] }): Promise<{ erpRef: string }>;
  createChangeOrderRequest(input: { number: string; projectErpNumber: string; estimatedHours: number; description: string }): Promise<{ erpRef: string }>;
  createTask(input: { type: string; title: string; projectErpNumber?: string }): Promise<{ erpRef: string }>;
  syncMasterData(): Promise<{ employees: number; projects: number; materials: number }>;
}

/** The client's existing OpenAI integration inside GrünERP (structured completion). */
export interface AiProvider {
  /** Classify an employee message into a supported intent and extract simple slots. */
  classify(text: string): Promise<{ intent: string; slots: Record<string, string>; tokens: number }>;
  /** Turn a voice transcript into report text fields. Must never invent hours, quantities, materials or approvals. */
  structureReport(transcript: string): Promise<{ comments?: string; siteConditions?: string; incompleteWork?: string; delayReasons?: string; tokens: number }>;
}

export interface SpeechToText {
  transcribe(input: { hint?: string; userName: string }): Promise<{ transcript: string }>;
}

export interface Translator {
  translate(text: string, target: Lang): Promise<{ text: string }>;
}

export interface PushProvider {
  send(input: { userId: string; title: string; body: string; urgent?: boolean }): Promise<void>;
}

// ───────────────────────────── mocks
async function log(prisma: PrismaService, system: string, operation: string, reference: string | undefined, payload: unknown) {
  await prisma.integrationLog.create({
    data: { system, operation, reference, payload: (payload ?? {}) as object, status: 'OK' },
  });
}

@Injectable()
export class MockErpGateway implements ErpGateway {
  constructor(private readonly prisma: PrismaService) {}
  private ref(prefix: string) {
    return `${prefix}-${Date.now().toString().slice(-6)}`;
  }
  async transferWorkReport(input: { number: string; projectErpNumber: string; payload: unknown }) {
    const erpRef = this.ref('ERP-WR');
    await log(this.prisma, 'GRUENERP', 'transferWorkReport', erpRef, input);
    return { erpRef };
  }
  async createPurchaseRequest(input: { number: string; projectErpNumber: string; items: { erpNo: string; quantity: number }[] }) {
    const erpRef = this.ref('PR');
    await log(this.prisma, 'GRUENERP', 'createPurchaseRequest', erpRef, input);
    return { erpRef };
  }
  async createChangeOrderRequest(input: { number: string; projectErpNumber: string; estimatedHours: number; description: string }) {
    const erpRef = this.ref('Q');
    await log(this.prisma, 'GRUENERP', 'createChangeOrderRequest', erpRef, input);
    return { erpRef };
  }
  async createTask(input: { type: string; title: string; projectErpNumber?: string }) {
    const erpRef = this.ref('T');
    await log(this.prisma, 'GRUENERP', 'createTask', erpRef, input);
    return { erpRef };
  }
  async syncMasterData() {
    const [employees, projects, materials] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.project.count(),
      this.prisma.material.count(),
    ]);
    await log(this.prisma, 'GRUENERP', 'syncMasterData', undefined, { employees, projects, materials });
    return { employees, projects, materials };
  }
}

const INTENTS: [string, RegExp][] = [
  ['NEXT_ASSIGNMENT', /(next|upcoming) (assignment|job)|where.*(go|next)/i],
  ['TOOLS_TODAY', /tools?.*(today|need)|what.*(bring|load)|equipment today/i],
  ['MATERIALS_FOR_PROJECT', /which materials|materials (are )?(required|needed)/i],
  ['TRANSLATE', /translat/i],
  ['WORK_REPORT_FROM_VOICE', /work report.*(voice|recording)|report from my voice/i],
  ['REQUEST_MATERIAL', /(need|request|order).*(additional )?material|report that we need/i],
  ['TIME_INSUFFICIENT', /(time|hours).*(insufficient|not enough)|insufficient/i],
  ['CONSTRUCTION_INSTRUCTIONS', /instruction/i],
  ['PREPARE_ADDITIONAL_WORK', /additional work|change.?order/i],
  ['DOCUMENT_TODAY', /document.*(today|completed)|what we (did|completed)/i],
  ['MACHINE_PROBLEM', /(problem|broken|defect).*(machin|excavator|mower|tool)|machinery/i],
  ['SHOW_DRAWINGS', /drawing/i],
  ['UNFINISHED_TASKS', /unfinished|still open|not (yet )?finished|remaining tasks/i],
];

/** Deterministic stand-in for the GrünERP OpenAI integration. */
@Injectable()
export class MockAiProvider implements AiProvider {
  constructor(private readonly prisma: PrismaService) {}
  async classify(text: string) {
    const hit = INTENTS.find(([, re]) => re.test(text));
    const slots: Record<string, string> = {};
    const lang = /russian/i.test(text) ? 'RU' : /german/i.test(text) ? 'DE' : /english/i.test(text) ? 'EN' : '';
    if (lang) slots.language = lang;
    const quoted = text.match(/["“](.+?)["”]/);
    if (quoted) slots.quoted = quoted[1];
    const qty = text.match(/(\d+(?:[.,]\d+)?)\s*(m³|m3|m²|m2|t|pcs|bags?|pieces|m)\b/i);
    if (qty) slots.quantity = qty[1].replace(',', '.');
    const tokens = 180 + text.length * 2;
    await log(this.prisma, 'OPENAI', 'classify', hit?.[0] ?? 'UNKNOWN', { text });
    return { intent: hit?.[0] ?? 'UNKNOWN', slots, tokens };
  }
  async structureReport(transcript: string) {
    const sentences = transcript.split(/(?<=[.!?])\s+/).filter(Boolean);
    const pick = (re: RegExp) => sentences.filter((s) => re.test(s)).join(' ') || undefined;
    const result = {
      siteConditions: pick(/(soil|ground|wet|rain|frost|site|clay|muddy|dry)/i),
      incompleteWork: pick(/(not finished|unfinished|tomorrow|remaining|still|left)/i),
      delayReasons: pick(/(delay|late|waited|waiting|because)/i),
      comments: sentences.filter((s) => !/(soil|ground|wet|rain|frost|not finished|unfinished|tomorrow|remaining|delay|late|waited|waiting)/i.test(s)).join(' ') || undefined,
      tokens: 400 + transcript.length,
    };
    await log(this.prisma, 'OPENAI', 'structureReport', undefined, { chars: transcript.length });
    return result;
  }
}

const SAMPLE_TRANSCRIPTS = [
  'We finished the natural stone paving on the terrace and set the edge stones along the lawn. The ground was wet in the morning because of rain, so we started half an hour late. The drainage at the north corner is not finished yet, we continue tomorrow. Customer asked whether the hedge can be planted next week.',
  'Today we laid the gravel base and compacted it. The soil is heavy clay on the east side. Planting of the hedges is still open, we need one more day.',
];

@Injectable()
export class MockSpeechToText implements SpeechToText {
  constructor(private readonly prisma: PrismaService) {}
  async transcribe(input: { hint?: string; userName: string }) {
    const transcript = input.hint?.trim() || SAMPLE_TRANSCRIPTS[input.userName.length % SAMPLE_TRANSCRIPTS.length];
    await log(this.prisma, 'OPENAI', 'speechToText', undefined, { chars: transcript.length });
    return { transcript };
  }
}

const PHRASES: Record<string, { DE: string; RU: string }> = {
  'please': { DE: 'bitte', RU: 'пожалуйста' },
  'today': { DE: 'heute', RU: 'сегодня' },
  'tomorrow': { DE: 'morgen', RU: 'завтра' },
  'start': { DE: 'Beginn', RU: 'начало' },
  'team': { DE: 'Team', RU: 'бригада' },
  'customer': { DE: 'Kunde', RU: 'клиент' },
  'gate': { DE: 'Tor', RU: 'ворота' },
  'dog': { DE: 'Hund', RU: 'собака' },
  'garden': { DE: 'Garten', RU: 'сад' },
  'hedge': { DE: 'Hecke', RU: 'живая изгородь' },
  'lawn': { DE: 'Rasen', RU: 'газон' },
  'terrace': { DE: 'Terrasse', RU: 'терраса' },
  'material': { DE: 'Material', RU: 'материал' },
  'schedule': { DE: 'Zeitplan', RU: 'график' },
  'changed': { DE: 'geändert', RU: 'изменён' },
  'urgent': { DE: 'dringend', RU: 'срочно' },
  'thank you': { DE: 'danke', RU: 'спасибо' },
};

/** Mock translation: canned word substitution with a language tag; real provider = GrünERP OpenAI. */
@Injectable()
export class MockTranslator implements Translator {
  constructor(private readonly prisma: PrismaService) {}
  async translate(text: string, target: Lang) {
    let out = text;
    if (target !== 'EN') {
      for (const [en, tr] of Object.entries(PHRASES)) out = out.replace(new RegExp(`\\b${en}\\b`, 'gi'), tr[target]);
    }
    const tagged = target === 'EN' ? out : `[${target}] ${out}`;
    await log(this.prisma, 'OPENAI', 'translate', target, { chars: text.length });
    return { text: tagged };
  }
}

@Injectable()
export class MockPushProvider implements PushProvider {
  constructor(private readonly prisma: PrismaService) {}
  async send(input: { userId: string; title: string; body: string; urgent?: boolean }) {
    await log(this.prisma, 'PUSH', 'send', input.userId, { title: input.title, urgent: !!input.urgent });
  }
}
