import type { Prisma } from '../generated/prisma/client.js';
import { minutesBetween } from '../core/util.js';

export const TIME_TYPES = ['WORK', 'PREPARATION', 'LOADING', 'TRAVEL', 'BREAK', 'DISPOSAL_TRIP', 'MATERIAL_COLLECTION'] as const;

const correctionInclude = {
  requestedBy: { select: { id: true, name: true } },
  decidedBy: { select: { id: true, name: true } },
  timeEntry: {
    include: {
      user: { select: { id: true, name: true } },
      project: { select: { id: true, name: true, erpNumber: true } },
    },
  },
} satisfies Prisma.TimeCorrectionInclude;

export const correctionIncludeArg = correctionInclude;

export const entryInclude = {
  user: { select: { id: true, name: true } },
  project: { select: { id: true, name: true, erpNumber: true } },
  servicePosition: { select: { id: true, posNo: true, title: true } },
  corrections: { where: { status: 'REQUESTED' }, orderBy: { createdAt: 'desc' }, take: 1, include: correctionInclude },
} satisfies Prisma.TimeEntryInclude;

export type CorrectionRow = Prisma.TimeCorrectionGetPayload<{ include: typeof correctionInclude }>;
export type EntryRow = Prisma.TimeEntryGetPayload<{ include: typeof entryInclude }>;

export function toCorrectionDto(c: CorrectionRow) {
  return {
    id: c.id,
    status: c.status,
    reason: c.reason,
    newStart: c.newStart,
    newEnd: c.newEnd,
    newType: c.newType,
    createdAt: c.createdAt,
    decidedAt: c.decidedAt,
    requestedBy: { id: c.requestedBy.id, name: c.requestedBy.name },
    decidedBy: c.decidedBy ? { id: c.decidedBy.id, name: c.decidedBy.name } : null,
    timeEntry: {
      id: c.timeEntry.id,
      type: c.timeEntry.type,
      start: c.timeEntry.start,
      end: c.timeEntry.end,
      user: { id: c.timeEntry.user.id, name: c.timeEntry.user.name },
      project: c.timeEntry.project
        ? { id: c.timeEntry.project.id, name: c.timeEntry.project.name, erpNumber: c.timeEntry.project.erpNumber }
        : null,
    },
  };
}

export function toEntryDto(e: EntryRow) {
  return {
    id: e.id,
    type: e.type,
    productive: e.productive,
    start: e.start,
    end: e.end,
    minutes: minutesBetween(e.start, e.end),
    source: e.source,
    status: e.status,
    note: e.note,
    user: { id: e.user.id, name: e.user.name },
    job: e.jobId ? { id: e.jobId } : null,
    project: e.project ? { id: e.project.id, name: e.project.name, erpNumber: e.project.erpNumber } : null,
    servicePosition: e.servicePosition
      ? { id: e.servicePosition.id, posNo: e.servicePosition.posNo, title: e.servicePosition.title }
      : null,
    pendingCorrection: e.corrections[0] ? toCorrectionDto(e.corrections[0]) : null,
  };
}

export const snapshot = (e: { start: Date; end: Date | null; type: string }) => ({
  start: e.start.toISOString(),
  end: e.end ? e.end.toISOString() : null,
  type: e.type,
});
