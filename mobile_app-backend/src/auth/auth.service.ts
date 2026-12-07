import { Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import type { Role } from '../generated/prisma/enums.js';
import type { JwtPayload } from '../core/auth.js';
import { PrismaService } from '../core/prisma.service.js';

export const loginSchema = z.object({ email: z.string().trim().toLowerCase(), password: z.string().min(1) });

const SURFACE: Record<Role, 'app' | 'office' | 'manager' | 'admin'> = {
  FIELD_EMPLOYEE: 'app',
  TEAM_LEADER: 'app',
  OFFICE_STAFF: 'office',
  OPERATIONAL_MANAGER: 'manager',
  ADMINISTRATOR: 'admin',
};

export const DEMO_PASSWORD = 'demo1234';
export const DEMO_ACCOUNTS: { role: Role; email: string }[] = [
  { role: 'FIELD_EMPLOYEE', email: 'employee@gruen-demo.de' },
  { role: 'TEAM_LEADER', email: 'teamleader@gruen-demo.de' },
  { role: 'OFFICE_STAFF', email: 'office@gruen-demo.de' },
  { role: 'OPERATIONAL_MANAGER', email: 'manager@gruen-demo.de' },
  { role: 'ADMINISTRATOR', email: 'admin@gruen-demo.de' },
];

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async login(input: z.infer<typeof loginSchema>) {
    const user = await this.prisma.user.findUnique({ where: { email: input.email } });
    if (!user || !user.active || !(await bcrypt.compare(input.password, user.passwordHash))) {
      throw new UnauthorizedException('Email or password is wrong');
    }
    const payload: JwtPayload = { sub: user.id, role: user.role };
    return { token: await this.jwt.signAsync(payload), user: await this.me(user.id) };
  }

  async me(userId: string) {
    const u = await this.prisma.user.findUnique({ where: { id: userId }, include: { team: true } });
    if (!u) throw new NotFoundException();
    return {
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      language: u.language,
      phone: u.phone,
      locationConsent: u.locationConsent,
      team: u.team ? { id: u.team.id, name: u.team.name, code: u.team.code, color: u.team.color, leaderId: u.team.leaderId } : null,
      surface: SURFACE[u.role],
    };
  }

  async demoAccounts() {
    const users = await this.prisma.user.findMany({ where: { email: { in: DEMO_ACCOUNTS.map((a) => a.email) } } });
    return DEMO_ACCOUNTS.map((a) => {
      const u = users.find((x) => x.email === a.email);
      return { role: a.role, name: u?.name ?? a.role, email: a.email, password: DEMO_PASSWORD, surface: SURFACE[a.role] };
    });
  }
}
