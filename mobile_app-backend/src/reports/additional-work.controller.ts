import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import type { z } from 'zod';
import { CurrentUser, FIELD_ROLES, Roles, type AuthUser } from '../core/auth.js';
import {
  AdditionalWorkService,
  additionalWorkQuerySchema,
  createAdditionalWorkSchema,
  customerDecisionSchema,
  prepareAdditionalWorkSchema,
} from './additional-work.service.js';

@Controller('additional-work')
export class AdditionalWorkController {
  constructor(private readonly service: AdditionalWorkService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Query({ schema: additionalWorkQuerySchema }) q: z.infer<typeof additionalWorkQuerySchema>) {
    return this.service.list(user, q);
  }

  @Get(':id')
  get(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.service.get(id, user);
  }

  @Roles(...FIELD_ROLES)
  @Post()
  create(@CurrentUser() user: AuthUser, @Body({ schema: createAdditionalWorkSchema }) body: z.infer<typeof createAdditionalWorkSchema>) {
    return this.service.create(user, body);
  }

  @Roles('OFFICE_STAFF')
  @Post(':id/prepare')
  prepare(@Param('id') id: string, @CurrentUser() user: AuthUser, @Body({ schema: prepareAdditionalWorkSchema }) body: z.infer<typeof prepareAdditionalWorkSchema>) {
    return this.service.prepare(id, user, body);
  }

  @Roles('OFFICE_STAFF')
  @Post(':id/send')
  send(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.service.send(id, user);
  }

  @Roles('OFFICE_STAFF', 'TEAM_LEADER')
  @Post(':id/customer-decision')
  decide(@Param('id') id: string, @CurrentUser() user: AuthUser, @Body({ schema: customerDecisionSchema }) body: z.infer<typeof customerDecisionSchema>) {
    return this.service.customerDecision(id, user, body);
  }
}
