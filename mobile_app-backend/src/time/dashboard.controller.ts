import { Controller, Get } from '@nestjs/common';
import { BACKOFFICE_ROLES, Roles } from '../core/auth.js';
import { DashboardService } from './dashboard.service.js';

@Roles(...BACKOFFICE_ROLES)
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get('planned-vs-actual')
  plannedVsActual() {
    return this.dashboard.plannedVsActual();
  }

  @Get('teams-today')
  teamsToday() {
    return this.dashboard.teamsToday();
  }
}
