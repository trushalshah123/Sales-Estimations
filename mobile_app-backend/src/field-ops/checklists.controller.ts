import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import type { z } from 'zod';
import { BACKOFFICE_ROLES, CurrentUser, Roles, type AuthUser } from '../core/auth.js';
import { ChecklistsService, entryPatchSchema } from './checklists.service.js';

@Controller('checklists')
export class ChecklistsController {
  constructor(private readonly checklists: ChecklistsService) {}

  @Get('today')
  today(@CurrentUser() user: AuthUser, @Query('teamId') teamId?: string) {
    return this.checklists.forToday(user, teamId);
  }

  @Roles(...BACKOFFICE_ROLES)
  @Get()
  all(@Query('date') date?: string) {
    return this.checklists.listAll(date);
  }

  @Roles('TEAM_LEADER')
  @Patch('entries/:id')
  setEntry(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body({ schema: entryPatchSchema }) body: z.infer<typeof entryPatchSchema>) {
    return this.checklists.setEntry(user, id, body);
  }

  @Roles('TEAM_LEADER')
  @Post(':id/confirm')
  confirm(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.checklists.confirm(user, id);
  }
}
