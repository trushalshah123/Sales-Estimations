import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../core/auth.js';
import { PrismaService } from '../core/prisma.service.js';

type Latest = { kind: string; title: string; subtitle: string; link: string; createdAt: Date; urgent: boolean };

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async office(user: AuthUser) {
    const p = this.prisma;
    const openChangeOrders = { status: { in: ['REPORTED', 'REQUEST_PREPARED', 'SENT_TO_CUSTOMER'] as ('REPORTED' | 'REQUEST_PREPARED' | 'SENT_TO_CUSTOMER')[] } };
    const [
      reportsSubmitted,
      correctionsPending,
      materialRequestsOpen,
      tasksOpen,
      changeOrdersOpen,
      unreadMessages,
      absencesPending,
      issuesOpen,
      reports,
      corrections,
      requests,
      tasks,
      changeOrders,
    ] = await Promise.all([
      p.workReport.count({ where: { status: 'SUBMITTED' } }),
      p.timeCorrection.count({ where: { status: 'REQUESTED' } }),
      p.materialRequest.count({ where: { status: 'REQUESTED' } }),
      p.task.count({ where: { status: 'OPEN' } }),
      p.additionalWork.count({ where: openChangeOrders }),
      p.message.count({ where: { senderId: { not: user.id }, reads: { none: { userId: user.id } } } }),
      p.absence.count({ where: { status: 'REQUESTED' } }),
      p.projectIssue.count({ where: { status: 'OPEN' } }),
      p.workReport.findMany({ where: { status: 'SUBMITTED' }, orderBy: { submittedAt: 'desc' }, take: 12, include: { project: true, team: true } }),
      p.timeCorrection.findMany({ where: { status: 'REQUESTED' }, orderBy: { createdAt: 'desc' }, take: 12, include: { requestedBy: true } }),
      p.materialRequest.findMany({ where: { status: 'REQUESTED' }, orderBy: { createdAt: 'desc' }, take: 12, include: { project: true, requestedBy: true } }),
      p.task.findMany({ where: { status: 'OPEN' }, orderBy: { createdAt: 'desc' }, take: 12, include: { project: true } }),
      p.additionalWork.findMany({ where: openChangeOrders, orderBy: { createdAt: 'desc' }, take: 12, include: { project: true, reportedBy: true } }),
    ]);

    const latest: Latest[] = [
      ...reports.map((r) => ({
        kind: 'WORK_REPORT',
        title: `Work report ${r.number} submitted`,
        subtitle: `${r.project.name} · ${r.team.name}`,
        link: `/office/work-reports/${r.id}`,
        createdAt: r.submittedAt ?? r.createdAt,
        urgent: false,
      })),
      ...corrections.map((c) => ({
        kind: 'TIME_CORRECTION',
        title: 'Time correction requested',
        subtitle: `${c.requestedBy.name}: ${c.reason}`,
        link: '/office/time',
        createdAt: c.createdAt,
        urgent: false,
      })),
      ...requests.map((m) => ({
        kind: 'MATERIAL_REQUEST',
        title: `Material request ${m.number}`,
        subtitle: `${m.project.name} · ${m.requestedBy.name}`,
        link: '/office/requests',
        createdAt: m.createdAt,
        urgent: m.urgent,
      })),
      ...tasks.map((t) => ({
        kind: 'TASK',
        title: t.title,
        subtitle: t.project ? `${t.project.name} · ${t.description}` : t.description,
        link: '/office/requests',
        createdAt: t.createdAt,
        urgent: false,
      })),
      ...changeOrders.map((a) => ({
        kind: 'CHANGE_ORDER',
        title: `Change-order request ${a.number}`,
        subtitle: `${a.project.name} · ${a.reportedBy.name}`,
        link: '/office/change-orders',
        createdAt: a.createdAt,
        urgent: false,
      })),
    ]
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, 12);

    return {
      counts: { reportsSubmitted, correctionsPending, materialRequestsOpen, tasksOpen, changeOrdersOpen, unreadMessages, absencesPending, issuesOpen },
      latest,
    };
  }
}
