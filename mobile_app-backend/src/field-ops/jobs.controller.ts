import { Body, Controller, Get, Param, Patch, Query } from '@nestjs/common';
import type { z } from 'zod';
import { CurrentUser, FIELD_ROLES, Roles, type AuthUser } from '../core/auth.js';
import { JobsService, jobStatusSchema } from './jobs.service.js';

@Controller()
export class JobsController {
  constructor(private readonly jobs: JobsService) {}

  @Get('jobs')
  list(@CurrentUser() user: AuthUser, @Query('from') from?: string, @Query('to') to?: string, @Query('teamId') teamId?: string) {
    return this.jobs.list(user, { from, to, teamId });
  }

  @Roles(...FIELD_ROLES)
  @Get('jobs/today')
  today(@CurrentUser() user: AuthUser) {
    return this.jobs.todayJobs(user);
  }

  @Get('jobs/:id')
  detail(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.jobs.detail(user, id);
  }

  @Roles(...FIELD_ROLES)
  @Patch('jobs/:id/status')
  setStatus(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body({ schema: jobStatusSchema }) body: z.infer<typeof jobStatusSchema>) {
    return this.jobs.setStatus(user, id, body.status);
  }

  @Roles(...FIELD_ROLES)
  @Get('me/resources')
  resources(@CurrentUser() user: AuthUser) {
    return this.jobs.myResources(user);
  }
}
