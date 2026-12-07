import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import type { z } from 'zod';
import { BACKOFFICE_ROLES, CurrentUser, Roles, type AuthUser } from '../core/auth.js';
import {
  QualityService,
  acceptanceSchema,
  createIssueSchema,
  issueQuerySchema,
  patchIssueSchema,
  qualityCheckSchema,
} from './quality.service.js';

@Controller()
export class QualityController {
  constructor(private readonly service: QualityService) {}

  @Get('projects/:id/quality')
  overview(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.service.overview(user, id);
  }

  @Roles('TEAM_LEADER', 'OPERATIONAL_MANAGER')
  @Post('projects/:id/quality-checks')
  check(@Param('id') id: string, @CurrentUser() user: AuthUser, @Body({ schema: qualityCheckSchema }) body: z.infer<typeof qualityCheckSchema>) {
    return this.service.createCheck(user, id, body);
  }

  @Post('projects/:id/issues')
  createIssue(@Param('id') id: string, @CurrentUser() user: AuthUser, @Body({ schema: createIssueSchema }) body: z.infer<typeof createIssueSchema>) {
    return this.service.createIssue(user, id, body);
  }

  @Roles('TEAM_LEADER')
  @Post('projects/:id/acceptance')
  accept(@Param('id') id: string, @CurrentUser() user: AuthUser, @Body({ schema: acceptanceSchema }) body: z.infer<typeof acceptanceSchema>) {
    return this.service.accept(user, id, body);
  }

  @Roles(...BACKOFFICE_ROLES)
  @Get('issues')
  listIssues(@Query({ schema: issueQuerySchema }) q: z.infer<typeof issueQuerySchema>) {
    return this.service.listIssues(q);
  }

  @Roles(...BACKOFFICE_ROLES)
  @Patch('issues/:id')
  patchIssue(@Param('id') id: string, @CurrentUser() user: AuthUser, @Body({ schema: patchIssueSchema }) body: z.infer<typeof patchIssueSchema>) {
    return this.service.patchIssue(id, user, body.status);
  }
}
