import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import type { z } from 'zod';
import { CurrentUser, FIELD_ROLES, Roles, type AuthUser } from '../core/auth.js';
import { AbsencesService, absenceDecisionSchema, absenceSchema } from './absences.service.js';

@Controller('absences')
export class AbsencesController {
  constructor(private readonly absences: AbsencesService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Query('status') status?: string, @Query('mine') mine?: string) {
    return this.absences.list(user, { status, mine });
  }

  @Roles(...FIELD_ROLES)
  @Post()
  create(@CurrentUser() user: AuthUser, @Body({ schema: absenceSchema }) body: z.infer<typeof absenceSchema>) {
    return this.absences.create(user, body);
  }

  @Roles('OPERATIONAL_MANAGER', 'OFFICE_STAFF')
  @Post(':id/decision')
  decide(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body({ schema: absenceDecisionSchema }) body: z.infer<typeof absenceDecisionSchema>) {
    return this.absences.decide(user, id, body);
  }
}
