import { ForbiddenException, Inject, Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { z } from 'zod';
import { isField, teamIdOf, type AuthUser } from '../core/auth.js';
import { Notifier } from '../core/services.js';
import { PrismaService } from '../core/prisma.service.js';
import { TRANSLATOR, type Translator } from '../core/integrations/index.js';
import type { Prisma } from '../generated/prisma/client.js';

export const createThreadSchema = z.object({
  title: z.string().trim().min(1).max(200),
  kind: z.enum(['PROJECT', 'TEAM', 'DIRECT']),
  projectId: z.string().optional(),
  teamId: z.string().optional(),
  body: z.string().trim().min(1).max(4000),
  urgent: z.boolean().optional(),
});
export const postMessageSchema = z.object({ body: z.string().trim().min(1).max(4000), urgent: z.boolean().optional() });
export const translateSchema = z.object({ target: z.enum(['EN', 'DE', 'RU']) });

const threadInclude = {
  project: { select: { id: true, name: true, erpNumber: true } },
  team: { select: { id: true, name: true, code: true, color: true } },
} satisfies Prisma.MessageThreadInclude;

@Injectable()
export class MessagesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifier: Notifier,
    @Inject(TRANSLATOR) private readonly translator: Translator,
  ) {}

  /** Threads a field user may see. Back-office sees all. */
  private visibility(user: AuthUser): Prisma.MessageThreadWhereInput {
    if (!isField(user)) return {};
    const teamId = teamIdOf(user)!;
    return {
      OR: [
        { kind: 'TEAM', teamId },
        { kind: 'PROJECT', project: { jobs: { some: { teamId } } } },
        { kind: 'DIRECT', OR: [{ teamId }, { messages: { some: { senderId: user.id } } }] },
      ],
    };
  }

  private async accessibleThread(user: AuthUser, id: string) {
    const thread = await this.prisma.messageThread.findFirst({ where: { id, ...this.visibility(user) }, include: threadInclude });
    if (!thread) throw new NotFoundException('Conversation not found');
    return thread;
  }

  private async summaries(user: AuthUser, threadIds: string[]) {
    const threads = await this.prisma.messageThread.findMany({ where: { id: { in: threadIds } }, include: threadInclude });
    const last = await Promise.all(
      threadIds.map((id) =>
        this.prisma.message.findFirst({ where: { threadId: id }, orderBy: { createdAt: 'desc' }, include: { sender: { select: { name: true } } } }),
      ),
    );
    const unread = await this.prisma.message.groupBy({
      by: ['threadId'],
      where: { threadId: { in: threadIds }, senderId: { not: user.id }, reads: { none: { userId: user.id } } },
      _count: { _all: true },
    });
    const unreadMap = new Map(unread.map((u) => [u.threadId, u._count._all]));
    const lastMap = new Map(last.filter((m) => m).map((m) => [m!.threadId, m!]));
    return threads
      .map((t) => {
        const m = lastMap.get(t.id);
        return {
          id: t.id,
          title: t.title,
          kind: t.kind,
          project: t.project,
          team: t.team,
          lastMessage: m ? { body: m.body, createdAt: m.createdAt, senderName: m.sender.name, urgent: m.urgent } : null,
          unread: unreadMap.get(t.id) ?? 0,
          sortAt: (m?.createdAt ?? t.createdAt).getTime(),
        };
      })
      .sort((a, b) => b.sortAt - a.sortAt)
      .map(({ sortAt: _s, ...rest }) => rest);
  }

  async listThreads(user: AuthUser) {
    const ids = await this.prisma.messageThread.findMany({ where: this.visibility(user), select: { id: true } });
    return this.summaries(user, ids.map((t) => t.id));
  }

  async listMessages(user: AuthUser, threadId: string) {
    await this.accessibleThread(user, threadId);
    const unread = await this.prisma.message.findMany({
      where: { threadId, senderId: { not: user.id }, reads: { none: { userId: user.id } } },
      select: { id: true },
    });
    if (unread.length) {
      await this.prisma.messageRead.createMany({ data: unread.map((m) => ({ messageId: m.id, userId: user.id })), skipDuplicates: true });
    }
    const messages = await this.prisma.message.findMany({
      where: { threadId },
      orderBy: { createdAt: 'asc' },
      include: { sender: { select: { id: true, name: true, role: true } }, reads: { include: { user: { select: { name: true } } }, orderBy: { readAt: 'asc' } } },
    });
    return messages.map((m) => ({
      id: m.id,
      body: m.body,
      language: m.language,
      urgent: m.urgent,
      createdAt: m.createdAt,
      sender: { id: m.sender.id, name: m.sender.name, role: m.sender.role },
      readBy: m.reads.map((r) => ({ userId: r.userId, name: r.user.name, readAt: r.readAt })),
    }));
  }

  private async deliver(
    user: AuthUser,
    thread: { id: string; title: string; teamId: string | null; projectId: string | null },
    body: string,
    urgent: boolean,
  ) {
    const message = await this.prisma.message.create({
      data: { threadId: thread.id, senderId: user.id, body, language: user.language, urgent },
      include: { sender: { select: { id: true, name: true, role: true } } },
    });
    let teamIds: string[] = [];
    if (thread.teamId) teamIds = [thread.teamId];
    else if (thread.projectId) {
      const jobs = await this.prisma.job.findMany({ where: { projectId: thread.projectId }, select: { teamId: true }, distinct: ['teamId'] });
      teamIds = jobs.map((j) => j.teamId);
    }
    const [fieldUsers, officeUsers] = await Promise.all([
      teamIds.length
        ? this.prisma.user.findMany({ where: { teamId: { in: teamIds }, active: true, role: { in: ['FIELD_EMPLOYEE', 'TEAM_LEADER'] } }, select: { id: true } })
        : Promise.resolve([]),
      this.prisma.user.findMany({ where: { role: 'OFFICE_STAFF', active: true }, select: { id: true } }),
    ]);
    const n = {
      kind: urgent ? 'URGENT_MESSAGE' : 'MESSAGE',
      title: `${urgent ? 'Urgent message' : 'New message'}: ${thread.title}`,
      body: `${user.name}: ${body.length > 120 ? `${body.slice(0, 117)}...` : body}`,
      urgent,
    };
    await this.notifier.notify(fieldUsers.map((u) => u.id), { ...n, link: `/app/messages/${thread.id}` }, user.id);
    await this.notifier.notify(officeUsers.map((u) => u.id), { ...n, link: '/office/messages' }, user.id);
    return message;
  }

  async post(user: AuthUser, threadId: string, input: z.infer<typeof postMessageSchema>) {
    const thread = await this.accessibleThread(user, threadId);
    const m = await this.deliver(user, thread, input.body, !!input.urgent);
    return {
      id: m.id,
      body: m.body,
      language: m.language,
      urgent: m.urgent,
      createdAt: m.createdAt,
      sender: { id: m.sender.id, name: m.sender.name, role: m.sender.role },
      readBy: [],
    };
  }

  async createThread(user: AuthUser, input: z.infer<typeof createThreadSchema>) {
    let { teamId, projectId } = input;
    if (input.kind === 'PROJECT' && !projectId) throw new BadRequestException('A project conversation needs a project');
    if (input.kind === 'TEAM' && !teamId && isField(user)) teamId = teamIdOf(user)!;
    if (input.kind === 'TEAM' && !teamId) throw new BadRequestException('A team conversation needs a team');
    if (input.kind !== 'PROJECT') projectId = input.kind === 'DIRECT' ? projectId : undefined;
    if (input.kind !== 'TEAM' && input.kind !== 'DIRECT') teamId = undefined;
    if (isField(user)) {
      const own = teamIdOf(user)!;
      if (input.kind === 'DIRECT' && !teamId) teamId = own;
      if (teamId && teamId !== own) throw new ForbiddenException('You can only start conversations with your own team');
      if (projectId) {
        const job = await this.prisma.job.findFirst({ where: { projectId, teamId: own }, select: { id: true } });
        if (!job) throw new ForbiddenException('This project is not assigned to your team');
      }
    }
    if (projectId && !(await this.prisma.project.findUnique({ where: { id: projectId }, select: { id: true } }))) throw new NotFoundException('Project not found');
    if (teamId && !(await this.prisma.team.findUnique({ where: { id: teamId }, select: { id: true } }))) throw new NotFoundException('Team not found');
    const thread = await this.prisma.messageThread.create({ data: { title: input.title, kind: input.kind, projectId, teamId } });
    await this.deliver(user, thread, input.body, !!input.urgent);
    return (await this.summaries(user, [thread.id]))[0];
  }

  async translate(user: AuthUser, messageId: string, target: 'EN' | 'DE' | 'RU') {
    const m = await this.prisma.message.findUnique({ where: { id: messageId }, select: { body: true, threadId: true } });
    if (!m) throw new NotFoundException('Message not found');
    await this.accessibleThread(user, m.threadId);
    const out = await this.translator.translate(m.body, target);
    return { text: out.text, target };
  }

  // ───────────── notifications
  async notifications(user: AuthUser) {
    const rows = await this.prisma.notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'desc' }, take: 50 });
    return rows.map((n) => ({ id: n.id, kind: n.kind, title: n.title, body: n.body, link: n.link, urgent: n.urgent, readAt: n.readAt, createdAt: n.createdAt }));
  }
  async unreadCount(user: AuthUser) {
    return { count: await this.prisma.notification.count({ where: { userId: user.id, readAt: null } }) };
  }
  async markRead(user: AuthUser, id: string) {
    await this.prisma.notification.updateMany({ where: { id, userId: user.id, readAt: null }, data: { readAt: new Date() } });
    return { ok: true };
  }
  async markAllRead(user: AuthUser) {
    await this.prisma.notification.updateMany({ where: { userId: user.id, readAt: null }, data: { readAt: new Date() } });
    return { ok: true };
  }
}
