import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { z } from 'zod';
import { isField, type AuthUser } from '../core/auth.js';
import { PrismaService } from '../core/prisma.service.js';
import { num, ymd } from '../core/util.js';

export type Ref = { id: string; name: string };

export const refOf = (x: { id: string; name: string }): Ref => ({ id: x.id, name: x.name });
export const teamRef = (t: { id: string; name: string; code: string; color: string }) => ({
  id: t.id,
  name: t.name,
  code: t.code,
  color: t.color,
});
export const projectRef = (p: { id: string; name: string; erpNumber: string }) => ({
  id: p.id,
  name: p.name,
  erpNumber: p.erpNumber,
});
export const attachmentDto = (a: { id: string; kind: string; name: string; url: string; mime: string; createdAt: Date }) => ({
  id: a.id,
  kind: a.kind,
  name: a.name,
  url: a.url,
  mime: a.mime,
  createdAt: a.createdAt,
});
export const numOrNull = (v: unknown): number | null => (v === null || v === undefined ? null : num(v));
export { ymd };

export const PNG_DATA_URL = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/;
export const signatureSchema = z
  .string()
  .regex(PNG_DATA_URL, 'Signature must be a PNG data URL (data:image/png;base64,...)');

/** Shared access checks: a project is "a field user's" if it has a job for their team. */
@Injectable()
export class ReportsAccess {
  constructor(private readonly prisma: PrismaService) {}

  async assertProjectAccess(user: AuthUser, projectId: string) {
    const project = await this.prisma.project.findUnique({ where: { id: projectId } });
    if (!project) throw new NotFoundException('Project not found');
    if (isField(user)) {
      if (!user.teamId) throw new ForbiddenException('You are not assigned to a team');
      const n = await this.prisma.job.count({ where: { projectId, teamId: user.teamId } });
      if (!n) throw new ForbiddenException('This project belongs to another team');
    }
    return project;
  }
}
