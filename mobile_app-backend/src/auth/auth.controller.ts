import { Body, Controller, Get, Post } from '@nestjs/common';
import { CurrentUser, Public, type AuthUser } from '../core/auth.js';
import { AuthService, loginSchema } from './auth.service.js';
import type { z } from 'zod';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post('login')
  login(@Body({ schema: loginSchema }) body: z.infer<typeof loginSchema>) {
    return this.auth.login(body);
  }

  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.auth.me(user.id);
  }

  @Public()
  @Get('demo-accounts')
  demoAccounts() {
    return this.auth.demoAccounts();
  }
}
