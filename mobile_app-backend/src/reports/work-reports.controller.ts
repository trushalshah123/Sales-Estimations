import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import type { z } from 'zod';
import { CurrentUser, FIELD_ROLES, Roles, type AuthUser } from '../core/auth.js';
import {
  WorkReportsService,
  approveSchema,
  createReportSchema,
  patchReportSchema,
  reportAttachmentSchema,
  reportQuerySchema,
  returnSchema,
  submitSchema,
  voiceSchema,
} from './work-reports.service.js';

@Controller('work-reports')
export class WorkReportsController {
  constructor(private readonly reports: WorkReportsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Query({ schema: reportQuerySchema }) q: z.infer<typeof reportQuerySchema>) {
    return this.reports.list(user, q);
  }

  @Get(':id')
  get(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.reports.get(id, user);
  }

  @Roles(...FIELD_ROLES)
  @Post()
  create(@CurrentUser() user: AuthUser, @Body({ schema: createReportSchema }) body: z.infer<typeof createReportSchema>) {
    return this.reports.createForJob(body.jobId, user);
  }

  @Roles(...FIELD_ROLES)
  @Patch(':id')
  patch(@Param('id') id: string, @CurrentUser() user: AuthUser, @Body({ schema: patchReportSchema }) body: z.infer<typeof patchReportSchema>) {
    return this.reports.patch(id, user, body);
  }

  @Roles(...FIELD_ROLES)
  @Post(':id/attachments')
  attach(@Param('id') id: string, @CurrentUser() user: AuthUser, @Body({ schema: reportAttachmentSchema }) body: z.infer<typeof reportAttachmentSchema>) {
    return this.reports.addAttachment(id, user, body);
  }

  @Roles(...FIELD_ROLES)
  @Post(':id/voice')
  voice(@Param('id') id: string, @CurrentUser() user: AuthUser, @Body({ schema: voiceSchema }) body: z.infer<typeof voiceSchema>) {
    return this.reports.voice(id, user, body);
  }

  @Roles('TEAM_LEADER')
  @Post(':id/submit')
  submit(@Param('id') id: string, @CurrentUser() user: AuthUser, @Body({ schema: submitSchema }) body: z.infer<typeof submitSchema>) {
    return this.reports.submit(id, user, body);
  }

  @Roles('OFFICE_STAFF')
  @Post(':id/return')
  returnReport(@Param('id') id: string, @CurrentUser() user: AuthUser, @Body({ schema: returnSchema }) body: z.infer<typeof returnSchema>) {
    return this.reports.returnReport(id, user, body);
  }

  @Roles('OFFICE_STAFF', 'OPERATIONAL_MANAGER')
  @Post(':id/approve')
  approve(@Param('id') id: string, @CurrentUser() user: AuthUser, @Body({ schema: approveSchema }) body: z.infer<typeof approveSchema>) {
    return this.reports.approve(id, user, body);
  }
}
