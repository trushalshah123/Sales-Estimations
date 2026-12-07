import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import type { z } from 'zod';
import { CurrentUser, FIELD_ROLES, Roles, type AuthUser } from '../core/auth.js';
import { CorrectionsService, correctionSchema, decisionSchema, officeEditSchema } from './corrections.service.js';
import { SheetService, weekApproveSchema } from './sheet.service.js';
import { TimeService, clockInSchema, teamSwitchSchema } from './time.service.js';

@Controller('time')
export class TimeController {
  constructor(
    private readonly time: TimeService,
    private readonly corrections: CorrectionsService,
    private readonly sheet: SheetService,
  ) {}

  @Roles(...FIELD_ROLES)
  @Get('status')
  status(@CurrentUser() user: AuthUser) {
    return this.time.status(user);
  }

  @Get('entries')
  entries(@CurrentUser() user: AuthUser, @Query('from') from?: string, @Query('to') to?: string, @Query('userId') userId?: string) {
    return this.time.list(user, { from, to, userId });
  }

  @Roles(...FIELD_ROLES)
  @Post('clock-in')
  clockIn(@CurrentUser() user: AuthUser, @Body({ schema: clockInSchema }) body: z.infer<typeof clockInSchema>) {
    return this.time.clockIn(user, body);
  }

  @Roles(...FIELD_ROLES)
  @Post('clock-out')
  clockOut(@CurrentUser() user: AuthUser) {
    return this.time.clockOut(user);
  }

  @Roles('TEAM_LEADER')
  @Post('team/switch')
  teamSwitch(@CurrentUser() user: AuthUser, @Body({ schema: teamSwitchSchema }) body: z.infer<typeof teamSwitchSchema>) {
    return this.time.teamSwitch(user, body);
  }

  @Roles('TEAM_LEADER')
  @Post('team/stop')
  teamStop(@CurrentUser() user: AuthUser) {
    return this.time.teamStop(user);
  }

  @Roles(...FIELD_ROLES)
  @Post('entries/:id/corrections')
  requestCorrection(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body({ schema: correctionSchema }) body: z.infer<typeof correctionSchema>,
  ) {
    return this.corrections.request(user, id, body);
  }

  @Get('corrections')
  listCorrections(@CurrentUser() user: AuthUser, @Query('status') status?: string) {
    return this.corrections.list(user, status);
  }

  @Roles('OFFICE_STAFF', 'OPERATIONAL_MANAGER')
  @Post('corrections/:id/decision')
  decide(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body({ schema: decisionSchema }) body: z.infer<typeof decisionSchema>) {
    return this.corrections.decide(user, id, body);
  }

  @Roles('OFFICE_STAFF')
  @Patch('entries/:id')
  officeEdit(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body({ schema: officeEditSchema }) body: z.infer<typeof officeEditSchema>) {
    return this.corrections.officeEdit(user, id, body);
  }

  @Get('entries/:id/audit')
  audit(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.corrections.audit_(user, id);
  }

  @Roles('TEAM_LEADER', 'OFFICE_STAFF', 'OPERATIONAL_MANAGER', 'ADMINISTRATOR')
  @Get('week')
  week(@CurrentUser() user: AuthUser, @Query('weekStart') weekStart?: string, @Query('teamId') teamId?: string) {
    return this.sheet.week(user, { weekStart, teamId });
  }

  @Roles('OFFICE_STAFF', 'OPERATIONAL_MANAGER')
  @Post('week/approve')
  approveWeek(@CurrentUser() user: AuthUser, @Body({ schema: weekApproveSchema }) body: z.infer<typeof weekApproveSchema>) {
    return this.sheet.approve(user, body);
  }
}
