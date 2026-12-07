import { Body, Controller, Get, Param, Patch, Post, Put, Query } from '@nestjs/common';
import type { z } from 'zod';
import { BACKOFFICE_ROLES, CurrentUser, Roles, type AuthUser } from '../core/auth.js';
import { AdminService, orgSettingsSchema, patchUserSchema } from './admin.service.js';
import { aiSettingsSchema } from './ai-settings.js';
import { DashboardService } from './dashboard.service.js';

@Controller()
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly dashboard: DashboardService,
  ) {}

  @Roles('ADMINISTRATOR', 'OPERATIONAL_MANAGER')
  @Get('admin/users')
  users() {
    return this.admin.users();
  }

  @Roles('ADMINISTRATOR')
  @Patch('admin/users/:id')
  patchUser(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body({ schema: patchUserSchema }) body: z.infer<typeof patchUserSchema>) {
    return this.admin.patchUser(user, id, body);
  }

  @Roles(...BACKOFFICE_ROLES)
  @Get('admin/teams')
  teams() {
    return this.admin.teams();
  }

  @Roles('ADMINISTRATOR')
  @Get('admin/ai-settings')
  aiSettings() {
    return this.admin.aiSettings();
  }

  @Roles('ADMINISTRATOR')
  @Put('admin/ai-settings')
  putAiSettings(@CurrentUser() user: AuthUser, @Body({ schema: aiSettingsSchema }) body: z.infer<typeof aiSettingsSchema>) {
    return this.admin.putAiSettings(user, body);
  }

  @Roles('ADMINISTRATOR')
  @Get('admin/ai-interactions')
  aiInteractions() {
    return this.admin.aiInteractions();
  }

  @Roles('ADMINISTRATOR', 'OFFICE_STAFF', 'OPERATIONAL_MANAGER')
  @Get('audit')
  audit(@Query('entity') entity?: string, @Query('source') source?: string) {
    return this.admin.auditLog(entity || undefined, source || undefined);
  }

  @Roles('ADMINISTRATOR')
  @Get('admin/integrations')
  integrations() {
    return this.admin.integrations();
  }

  @Roles('ADMINISTRATOR')
  @Post('admin/integrations/sync')
  sync(@CurrentUser() user: AuthUser) {
    return this.admin.sync(user);
  }

  @Roles('ADMINISTRATOR')
  @Put('admin/settings')
  putSettings(@CurrentUser() user: AuthUser, @Body({ schema: orgSettingsSchema }) body: z.infer<typeof orgSettingsSchema>) {
    return this.admin.putSettings(user, body);
  }

  @Roles(...BACKOFFICE_ROLES)
  @Get('dashboard/office')
  office(@CurrentUser() user: AuthUser) {
    return this.dashboard.office(user);
  }
}
