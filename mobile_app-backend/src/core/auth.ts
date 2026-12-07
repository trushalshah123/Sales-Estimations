import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
  createParamDecorator,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Role } from '../generated/prisma/enums.js';
import { PrismaService } from './prisma.service.js';

/** The signed-in user attached to every authenticated request. */
export type AuthUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  teamId: string | null;
  language: 'EN' | 'DE' | 'RU';
};

export type JwtPayload = { sub: string; role: Role };

const IS_PUBLIC = 'isPublic';
const ROLES = 'roles';

export const FIELD_ROLES: Role[] = ['FIELD_EMPLOYEE', 'TEAM_LEADER'];
export const BACKOFFICE_ROLES: Role[] = ['OFFICE_STAFF', 'OPERATIONAL_MANAGER', 'ADMINISTRATOR'];

/** Route needs no token. */
export const Public = () => SetMetadata(IS_PUBLIC, true);
/** Restrict a route (or controller) to some roles. */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES, roles);

export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthUser => {
  return ctx.switchToHttp().getRequest().user;
});

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    if (ctx.getType() !== 'http') return true;
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [ctx.getHandler(), ctx.getClass()]);
    const req = ctx.switchToHttp().getRequest();
    const header: string | undefined = req.headers.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7) : undefined;

    if (token) {
      try {
        req.user = await this.resolve(token);
      } catch {
        if (!isPublic) throw new UnauthorizedException('Session expired. Please log in again.');
      }
    }
    if (isPublic) return true;
    if (!req.user) throw new UnauthorizedException('Please log in');

    const roles = this.reflector.getAllAndOverride<Role[]>(ROLES, [ctx.getHandler(), ctx.getClass()]);
    if (roles?.length && !roles.includes(req.user.role)) {
      throw new ForbiddenException('You do not have access to this');
    }
    return true;
  }

  async resolve(token: string): Promise<AuthUser> {
    const payload = await this.jwt.verifyAsync<JwtPayload>(token);
    const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user || !user.active) throw new UnauthorizedException();
    return { id: user.id, name: user.name, email: user.email, role: user.role, teamId: user.teamId, language: user.language };
  }
}

// ───────────── scope helpers
export function isField(user: AuthUser) {
  return user.role === 'FIELD_EMPLOYEE' || user.role === 'TEAM_LEADER';
}
export function isBackoffice(user: AuthUser) {
  return !isField(user);
}
/** Team of a field user (403 if the field user has no team). Returns null for back-office users. */
export function teamIdOf(user: AuthUser): string | null {
  if (!isField(user)) return null;
  if (!user.teamId) throw new ForbiddenException('You are not assigned to a team');
  return user.teamId;
}
/** Field users may only touch their own team's records. */
export function assertTeamAccess(user: AuthUser, teamId: string | null | undefined) {
  if (isField(user) && teamId !== user.teamId) throw new ForbiddenException('This belongs to another team');
}
